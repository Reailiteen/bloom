import type MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { Href } from 'expo-router';
import type { ComponentProps } from 'react';
import type { GrowthModuleId } from '../lib/growth-modules';

export const moduleContent: Record<GrowthModuleId, { title: string; description: string; icon: 'school' | 'menu-book' | 'check-box' }> = {
  study: {
    title: 'Study',
    description: 'Make room for focused learning, one session at a time.',
    icon: 'school',
  },
  read: {
    title: 'Read',
    description: 'Keep the books and articles you want to finish in one quiet place.',
    icon: 'menu-book',
  },
  tasks: {
    title: 'Tasks',
    description: 'Capture priorities, give them a date, and make progress visible.',
    icon: 'check-box',
  },
};

export type GrowthSection = {
  id: string;
  label: string;
  title: string;
  description: string;
  icon: ComponentProps<typeof MaterialIcons>['name'];
};

export const studySections: GrowthSection[] = [
  { id: 'today', label: 'Today', title: 'Today', description: 'Your next study activity.', icon: 'today' },
  { id: 'subjects', label: 'Subjects', title: 'Subjects', description: 'Materials, topics, and assessments.', icon: 'account-tree' },
  { id: 'practice', label: 'Practice & Review', title: 'Practice & Review', description: 'Practice questions and review due topics.', icon: 'quiz' },
  { id: 'exams', label: 'Mock Exams', title: 'Mock Exams', description: 'Take an exam and review your results.', icon: 'assignment' },
  { id: 'tutor', label: 'AI Study Tutor', title: 'AI Study Tutor', description: 'Ask for explanations and guided hints.', icon: 'forum' },
];

const studyParents: Record<string, string> = {
  plan: 'today', progress: 'today', 'learning-check': 'today', 'active-session': 'today', 'session-complete': 'today',
  courses: 'subjects', resources: 'subjects', 'document-help': 'tutor', more: 'today',
};

export function studyNavigationSection(id: string) {
  return studyParents[id] ?? id;
}

export function sectionHref(moduleId: GrowthModuleId, sectionId: string, context?: { itemId?: string; documentId?: string }): Href {
  if (moduleId === 'study' && sectionId === 'today') return context ? { pathname: '/study', params: context } : '/study';
  const params = { section: sectionId, ...context };
  switch (moduleId) {
    case 'study': return { pathname: '/apps/study/[section]', params };
    case 'read': return { pathname: '/apps/read/[section]', params };
    case 'tasks': return { pathname: '/apps/tasks/[section]', params };
  }
}

export const moduleSections: Record<GrowthModuleId, GrowthSection[]> = {
  study: [
    ...studySections,
    { id: 'plan', label: 'Plan', title: 'Weekly plan', description: 'Set a flexible weekly target.', icon: 'calendar-month' },
    { id: 'courses', label: 'Courses', title: 'Courses and lessons', description: 'Organize subjects, courses, and lessons.', icon: 'account-tree' },
    { id: 'more', label: 'More', title: 'Study tools', description: 'Practice, exams, tutor, and materials.', icon: 'apps' },
    { id: 'progress', label: 'Progress', title: 'Your study progress', description: 'Review sessions and learning activity.', icon: 'insights' },
    { id: 'resources', label: 'Documents', title: 'Study documents', description: 'Your private course materials.', icon: 'folder-open' },
    { id: 'document-help', label: 'Document help', title: 'Document help', description: 'Ask about a source with citations.', icon: 'manage-search' },
    { id: 'learning-check', label: 'Learning check', title: 'Learning check', description: 'Save a short reflection after a session.', icon: 'fact-check' },
    { id: 'active-session', label: 'Focus session', title: 'Focus session', description: 'A focused study session.', icon: 'timer' },
    { id: 'session-complete', label: 'Session complete', title: 'Session complete', description: 'Review your saved session.', icon: 'check-circle' },
  ],
  read: [
    { id: 'library', label: 'Reading list', title: 'Your reading list', description: 'Continue a book, update progress, or see recent sessions.', icon: 'bookmarks' },
    { id: 'discover', label: 'Discover', title: 'Find your next read', description: 'Explore public-domain books and free catalog metadata.', icon: 'explore' },
    { id: 'notes', label: 'Notes and reflection', title: 'Notes and reflection', description: 'Save notes, vocabulary, and reflections by page or section.', icon: 'edit-note' },
    { id: 'reader', label: 'Reader files', title: 'Your document reader', description: 'Open authorized files supported on this device.', icon: 'auto-stories' },
  ],
  tasks: [
    { id: 'today', label: 'Today', title: 'Your next steps', description: 'Capture tasks and clear today’s list.', icon: 'today' },
    { id: 'projects', label: 'Projects', title: 'Projects and milestones', description: 'Break outcomes into milestones and tasks.', icon: 'account-tree' },
    { id: 'focus', label: 'Task focus', title: 'Focus on one step', description: 'Count focused time toward a task.', icon: 'timer' },
    { id: 'breakdown', label: 'Break down a task', title: 'Make a task easier to start', description: 'Edit and approve AI drafted steps.', icon: 'format-list-bulleted' },
  ],
};
