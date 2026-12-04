#!/usr/bin/env python3
"""Validate cross-references in the Bloom Figma handoff package."""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path


HANDOFF = Path(__file__).resolve().parents[1]
REPO = HANDOFF.parents[1]


def read_json(name: str):
    path = HANDOFF / name
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"{name}: {exc}") from exc


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def main() -> int:
    screens_doc = read_json("screens.json")
    flows_doc = read_json("flows.json")
    interactions_doc = read_json("interactions.json")
    tokens_doc = read_json("design-tokens.json")
    screenshot_doc = read_json("screenshots/manifest.json")

    screens = screens_doc["screens"]
    screen_ids = [screen["screenId"] for screen in screens]
    screen_id_set = set(screen_ids)
    require(len(screen_ids) == len(screen_id_set), "duplicate screenId")
    required_screen_fields = (
        "screenId", "name", "purpose", "domain", "platforms", "userRoles",
        "sourceCodePaths", "entryPoints", "exitPoints", "visibleInformation",
        "uiComponents", "userActions", "navigationDestinations",
        "requiredPermissions", "backendDependencies", "implementationStatus",
        "statusEvidence", "variants",
    )
    for screen in screens:
        require(all(field in screen for field in required_screen_fields),
                f"incomplete screen record: {screen.get('screenId', '<unknown>')}")
        for field in required_screen_fields[4:15]:
            require(isinstance(screen[field], list),
                    f"{screen['screenId']} field {field} must be a list")
        require(bool(screen["entryPoints"]),
                f"screen without entry point: {screen['screenId']}")

    variants = [variant["variantId"] for screen in screens for variant in screen["variants"]]
    require(len(variants) == len(set(variants)), "duplicate variantId")
    require(screens_doc["counts"]["screens"] == len(screens), "screen count mismatch")
    require(screens_doc["counts"]["screenVariants"] == len(variants), "variant count mismatch")

    for field in ("exitPoints", "navigationDestinations"):
        for screen in screens:
            for destination in screen.get(field, []):
                require(destination in screen_id_set,
                        f"{screen['screenId']} has unknown {field} destination {destination}")

    for screen in screens:
        for source in screen.get("sourceCodePaths", []):
            require((REPO / source).is_file(), f"missing screen source file: {source}")

    routes = screens_doc["routeCoverage"]
    require(len(routes) == screens_doc["counts"]["expoRouteFiles"], "Expo route count mismatch")
    for route in routes:
        source = route["sourceCodePath"]
        require((REPO / source).is_file(), f"missing Expo route source: {source}")
        if route["kind"] == "route":
            require(route["screenId"] in screen_id_set, f"unmapped Expo route: {source}")

    website_routes = screens_doc["websiteRouteCoverage"]
    require(len(website_routes) == screens_doc["counts"]["websitePageFiles"],
            "website route count mismatch")
    for route in website_routes:
        source = route["sourceCodePath"]
        require((REPO / source).is_file(), f"missing website route source: {source}")
        require(route["screenId"] in screen_id_set, f"unmapped website route: {source}")

    flows = flows_doc["flows"]
    flow_ids = [flow["flowId"] for flow in flows]
    require(len(flow_ids) == len(set(flow_ids)), "duplicate flowId")
    require(flows_doc["counts"]["flows"] == len(flows), "flow count mismatch")
    for flow in flows:
        require(bool(flow.get("completionCriteria")),
                f"{flow['flowId']} has no completion criteria")
        require(bool(flow.get("expectedStateChanges")),
                f"{flow['flowId']} has no expected state changes")
        require(bool(flow.get("alternativeOutcomes")),
                f"{flow['flowId']} has no alternative outcomes")
        require(flow["startingScreenId"] in screen_id_set,
                f"{flow['flowId']} has unknown start screen")
        for destination in flow["destinationScreenIds"]:
            require(destination in screen_id_set,
                    f"{flow['flowId']} has unknown destination {destination}")
        for step in flow["sequentialInteractions"]:
            require(step["destinationScreenId"] in screen_id_set,
                    f"{flow['flowId']} step {step['step']} has unknown destination")
        diagram = HANDOFF / flow["mermaidDiagramPath"]
        require(diagram.is_file(), f"missing Mermaid diagram: {flow['mermaidDiagramPath']}")
        require(diagram.read_text(encoding="utf-8").strip().startswith("flowchart"),
                f"invalid Mermaid flowchart header: {flow['mermaidDiagramPath']}")

    interactions = interactions_doc["interactions"]
    interaction_ids = [item["interactionId"] for item in interactions]
    require(len(interaction_ids) == len(set(interaction_ids)), "duplicate interactionId")
    require(interactions_doc["counts"]["interactions"] == len(interactions),
            "interaction count mismatch")
    for item in interactions:
        required_interaction_fields = (
            "elementName", "elementType", "trigger", "destinationScreenIds",
            "interactionBehavior", "transitionType", "conditions", "stateChanges",
            "expectedFeedback", "prototypeMethod",
        )
        require(all(field in item for field in required_interaction_fields),
                f"incomplete interaction record: {item['interactionId']}")
        require(isinstance(item["destinationScreenIds"], list),
                f"{item['interactionId']} destinations must be a list")
        for field in required_interaction_fields:
            if field != "destinationScreenIds":
                require(bool(item[field]),
                        f"{item['interactionId']} has empty {field}")
        require(item["sourceScreenId"] in screen_id_set,
                f"{item['interactionId']} has unknown source")
        for destination in item["destinationScreenIds"]:
            require(destination in screen_id_set,
                    f"{item['interactionId']} has unknown destination {destination}")
        require(bool(item["expectedFeedback"]), f"{item['interactionId']} has no feedback")

    required_actions = {
        (screen["screenId"], action)
        for screen in screens
        for action in screen.get("userActions", [])
    }
    mapped_actions = {
        (item["sourceScreenId"], item["elementName"])
        for item in interactions
    }
    missing_actions = required_actions - mapped_actions
    require(not missing_actions, f"unmapped screen actions: {sorted(missing_actions)[:10]}")
    require(interactions_doc["counts"]["screenActionCoverage"] == len(required_actions),
            "screen action coverage count mismatch")
    require(interactions_doc["counts"]["explicitAdditionalControls"] ==
            len(interactions) - len(required_actions), "additional control count mismatch")

    status_values = set(screens_doc["statusValues"])
    for screen in screens:
        require(screen["implementationStatus"] in status_values,
                f"unknown implementation status on {screen['screenId']}")

    require(tokens_doc["schemaVersion"] and tokens_doc["themes"].keys() ==
            {"light", "dark", "highContrast"}, "missing design tokens or theme")
    require(len(tokens_doc["components"]) == 15, "reusable component family count mismatch")
    capture = screenshot_doc["currentCapture"]
    captured_files = capture.get("capturedFiles", [])
    require(isinstance(captured_files, list), "screenshot capturedFiles must be a list")
    if captured_files:
        require(bool(capture.get("privacyReview")),
                "current screenshots require a recorded privacy review")
    screenshots_root = (HANDOFF / "screenshots").resolve()
    screens_by_id = {screen["screenId"]: screen for screen in screens}
    for item in captured_files:
        required_capture_fields = ("path", "screenId", "captured", "theme", "locale", "role")
        require(all(field in item and item[field] for field in required_capture_fields),
                f"incomplete screenshot capture record: {item.get('path', '<unknown>')}")
        relative_path = Path(item["path"])
        require(not relative_path.is_absolute() and ".." not in relative_path.parts,
                f"unsafe screenshot path: {item['path']}")
        screenshot_path = (screenshots_root / relative_path).resolve()
        require(screenshot_path.is_relative_to(screenshots_root),
                f"screenshot escapes handoff directory: {item['path']}")
        require(screenshot_path.is_file(), f"missing screenshot: {item['path']}")
        require(item["screenId"] in screens_by_id,
                f"screenshot has unknown screenId: {item['screenId']}")
        variant_id = item.get("variantId")
        if variant_id:
            valid_variant_ids = {variant["variantId"] for variant in screens_by_id[item["screenId"]]["variants"]}
            require(variant_id in valid_variant_ids,
                    f"screenshot has unknown variantId: {variant_id}")
        require(item["theme"] in tokens_doc["themes"],
                f"screenshot has unknown theme: {item['theme']}")

    required_files = [
        "00-master-overview.md", "01-application-architecture.md",
        "02-screen-inventory.md", "03-user-flows.md", "04-interaction-map.md",
        "05-state-simulation.md", "06-design-system.md", "07-ux-audit.md",
        "08-figma-architecture.md", "09-platform-differences.md",
        "10-implementation-status.md", "11-figma-execution-plan.md",
        "12-chatgpt-work-master-prompt.md", "screens.json", "flows.json",
        "interactions.json", "design-tokens.json",
    ]
    for name in required_files:
        require((HANDOFF / name).is_file(), f"missing required deliverable: {name}")

    print(
        "PASS: "
        f"{len(screens)} screens, {len(variants)} variants, {len(flows)} flows, "
        f"{len(interactions)} interactions; all routes, actions, destinations, "
        "source paths, diagrams, themes, completion criteria, and required deliverables resolve."
    )
    print(
        f"INFO: {len(routes)} Expo route/layout files; {len(website_routes)} website pages; "
        f"{len(required_actions)} screen actions covered; 15 reusable component families; "
        f"{interactions_doc['counts']['explicitAdditionalControls']} additional controls; "
        f"{len(captured_files)} reviewed screenshots resolve."
    )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (KeyError, TypeError, ValueError) as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
