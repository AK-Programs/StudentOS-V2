export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: 'student' | 'teacher' | 'admin' | 'super_admin';
  grade: string;
  section: string;
  schoolId: string;
  hasSufficientData?: boolean;
}

export interface Task {
  id: string;
  title: string;
  subject?: string;
  completed: boolean;
  dueDate?: string;
  updatedAt?: string;
}
