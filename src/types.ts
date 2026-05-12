export type UserRole = 'student' | 'admin';

export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  displayName?: string;
  photoURL?: string;
  isPremium: boolean;
  subscriptionExpiresAt?: string;
  createdAt: string;
  mobileNo?: string;
  collegeName?: string;
  place?: string;
  state?: string;
  isVerified: boolean;
}

export type TopicCategory = 
  | 'General Pathology'
  | 'Hematology'
  | 'Systemic Pathology'
  | 'General Microbiology'
  | 'Systemic Microbiology'
  | 'Virology'
  | 'Parasitology'
  | 'Quarterly Tests';

export const TOPIC_CATEGORIES: TopicCategory[] = [
  'General Pathology',
  'Hematology',
  'Systemic Pathology',
  'General Microbiology',
  'Systemic Microbiology',
  'Virology',
  'Parasitology',
  'Quarterly Tests'
];

export const CHAPTERS_BY_CATEGORY: Record<TopicCategory, string[]> = {
  'General Pathology': [
    'Chapter-01 Introduction to Pathology',
    'Chapter-02 Techniques for the Study of Pathology',
    'Chapter-03 Cell Injury and Cellular Adaptations',
    'Chapter-04 Immunopathology Including Amyloidosis',
    'Chapter-05 Haemodynamic Disorders',
    'Chapter-06 Inflammation and Healing',
    'Chapter-07 Infectious and Parasitic Diseases',
    'Chapter-08 Neoplasia',
    'Chapter-09 Environmental and Nutritional Diseases',
    'Chapter-10 Genetic and Paediatric Diseases'
  ],
  'Hematology': [
    'Chapter-11 The Blood Vessels and Lymphatics',
    'Chapter-12 The Haematopoietic System',
    'Chapter-13 The Lymphoid System'
  ],
  'Systemic Pathology': [
    'Chapter-14 The Heart',
    'Chapter-15 The Respiratory System',
    'Chapter-16 The Eye, ENT and Neck',
    'Chapter-17 The Oral Cavity and Salivary Glands',
    'Chapter-18 The Gastrointestinal Tract',
    'Chapter-19 The Liver, Biliary Tract and Exocrine Pancreas',
    'Chapter-20 The Kidney and Lower Urinary Tract',
    'Chapter-21 The Male Reproductive System and Prostate',
    'Chapter-22 The Female Genital Tract',
    'Chapter-23 The Breast',
    'Chapter-24 The Skin',
    'Chapter-25 The Endocrine System',
    'Chapter-26 The Musculoskeletal System',
    'Chapter-27 Soft Tissue Tumours',
    'Chapter-28 The Nervous System',
    'Chapter-29 Diagnostic Cytopathology'
  ],
  'General Microbiology': [
    'Chapter-01 Introduction and History',
    'Chapter-02 Microscopy',
    'Chapter-03.1 General Bacteriology: Bacterial Taxonomy',
    'Chapter-03.2 Morphology and Physiology of Bacteria',
    'Chapter-03.3 Laboratory Diagnosis of Bacterial Infections',
    'Chapter-03.4 Bacterial Genetics',
    'Chapter-03.5 Antimicrobial Agents and Antimicrobial Resistance',
    'Chapter-03.6 Pathogenesis of Bacterial Infections',
    'Chapter-03.7 Overview of Bacterial Infections'
  ],
  'Systemic Microbiology': ['Systemic Microbiology Basics'],
  'Virology': ['Virology Basics'],
  'Parasitology': ['Parasitology Basics'],
  'Quarterly Tests': [
    'First Quarterly Test',
    'Second Quarterly Test',
    'Third Quarterly Test',
    'Final Quarterly Test'
  ]
};

export interface Topic {
  id: string;
  name: string;
  description: string;
  category: TopicCategory;
  chapterName: string;
  isPremium: boolean;
  createdBy: string;
  createdAt: string;
}

export interface Question {
  id: string;
  topicId: string;
  text: string;
  options: string[];
  correctOptionIndex: number;
  explanation?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  createdAt: string;
}

export interface QuizAnswer {
  questionId: string;
  selectedOption: number;
  isCorrect: boolean;
}

export interface QuizSession {
  id: string;
  studentId: string;
  topicId: string;
  score: number;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  timestamp: string;
  answers: QuizAnswer[];
}

export interface AdminAction {
  id: string;
  type: 'create' | 'update' | 'delete' | 'bulk_generate' | 'bulk_delete' | 'bulk_edit';
  collection: 'topics' | 'questions';
  targetId: string;
  targetName: string;
  path?: string;
  previousData?: any;
  newData?: any;
  timestamp: string;
  adminId: string;
}
