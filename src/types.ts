export type AppView = 'home' | 'citizenship' | 'renewal' | 'track' | 'archive' | 'admin';
export type AdminTab = 'overview' | 'citizenship' | 'renewals' | 'registry' | 'archive' | 'chat' | 'settings';
export type RequestStatus = 'pending' | 'approved' | 'rejected';

export interface CountrySettings {
  countryName: string;
  governmentType: string;
  capital: string;
  currencyName: string;
  currencyCode: string;
  motto: string;
  announcement: string;
  taxRate: number;
  idValidityYears: number;
  budget: number;
}

export interface Region {
  id: string;
  name: string;
  center: string;
}

export interface AdminAccount {
  id: string;
  ackn?: string;
  password: string;
  displayName: string;
  roleTitle: string;
  isSuperAdmin: boolean;
}

export interface Citizen {
  ackn: string;
  fullName: string;
  motherName: string;
  fatherName: string;
  birthDate: string;
  birthPlace: string;
  region: string;
  serial: string;
  issueDate: string;
  expiryDate: string;
  profession: string;
  oneTimePassword?: string;
  password?: string;
  mustChangePassword?: boolean;
}

export interface CitizenshipApp {
  ref: string;
  firstName: string;
  lastName: string;
  fullName: string;
  motherName: string;
  fatherName: string;
  birthDate: string;
  birthPlace: string;
  email: string;
  profession: string;
  region: string;
  statement: string;
  status: RequestStatus;
  createdAt: string;
  decisionNote: string;
  assignedAckn: string;
}

export interface RenewalRequest {
  ref: string;
  ackn: string;
  fullName: string;
  region: string;
  delivery: string;
  notes: string;
  status: RequestStatus;
  createdAt: string;
  decisionNote: string;
  newSerial: string;
}

export interface Decree {
  id: string;
  title: string;
  summary: string;
  date: string;
  author: string;
}

export interface AuditEntry {
  id: string;
  time: string;
  actor: string;
  text: string;
}

export interface AdminMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  content: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  targetKey: string;
  title: string;
  message: string;
  createdAt: string;
}

export interface ArchiveDoc {
  id: string;
  docNo: string;
  title: string;
  category: string;
  summary: string;
  docDate: string;
  author: string;
  createdAt: string;
}

export interface ArchiveRequest {
  ref: string;
  requestType: 'query' | 'addition';
  requesterName: string;
  requesterContact: string;
  docNo: string;
  title: string;
  category: string;
  queryText: string;
  docDate: string;
  summary: string;
  status: RequestStatus;
  decisionNote: string;
  resultPdfUrl: string;
  createdAt: string;
}

export interface AppState {
  settings: CountrySettings;
  regions: Region[];
  admins: AdminAccount[];
  citizens: Citizen[];
  citizenshipApps: CitizenshipApp[];
  renewalRequests: RenewalRequest[];
  decrees: Decree[];
  auditLog: AuditEntry[];
  adminMessages: AdminMessage[];
  archiveDocs: ArchiveDoc[];
  archiveRequests: ArchiveRequest[];
}
