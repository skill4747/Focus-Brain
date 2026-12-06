import {
  BarChart3, BookMarked, BookOpen, ClipboardList, FileQuestion, FileSpreadsheet, FolderTree, History, Images, LayoutDashboard, Library, Mail,
  RotateCcw, Shield, Target, UserCircle, Users,
} from 'lucide-react';
import type { NavSection } from '@/components/layout/AppShell';

export const studentNav: NavSection[] = [
  { items: [{ to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true }] },
  {
    title: 'Study',
    items: [
      { to: '/app/subjects', label: 'Subjects', icon: BookOpen },
      { to: '/app/practice', label: 'Practice', icon: Target },
      { to: '/app/questions', label: 'Question bank', icon: Library },
      { to: '/app/bookmarks', label: 'Bookmarks', icon: BookMarked },
      { to: '/app/review', label: 'Review mistakes', icon: RotateCcw },
    ],
  },
  { title: 'Assessment', items: [{ to: '/app/exams', label: 'Mock exams', icon: ClipboardList }] },
  {
    title: 'Progress',
    items: [
      { to: '/app/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/app/history', label: 'History', icon: History },
      { to: '/app/profile', label: 'Profile', icon: UserCircle },
    ],
  },
];

export const adminNav: NavSection[] = [
  { items: [{ to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true }] },
  {
    title: 'Content',
    items: [
      { to: '/admin/questions', label: 'Questions', icon: FileQuestion },
      { to: '/admin/import', label: 'Bulk import', icon: FileSpreadsheet },
      { to: '/admin/subjects', label: 'Subjects & topics', icon: FolderTree },
      { to: '/admin/media', label: 'Image library', icon: Images },
      { to: '/admin/exams', label: 'Mock exams', icon: ClipboardList },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/admin/students', label: 'Students', icon: Users, adminOnly: true },
      { to: '/admin/messages', label: 'Messages', icon: Mail, adminOnly: true },
      { to: '/admin/team', label: 'Team & access', icon: Shield, adminOnly: true },
    ],
  },
];
