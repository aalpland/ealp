import { AppState } from './types';

export function createEmptyState(): AppState {
  return {
    settings: {
      countryName: 'Alp Özgür Cumhuriyeti',
      governmentType: 'Özgür Cumhuriyet',
      capital: '',
      currencyName: '',
      currencyCode: '',
      motto: '',
      announcement: '',
      taxRate: 0,
      idValidityYears: 10,
      budget: 0,
    },
    regions: [],
    admins: [],
    citizens: [],
    citizenshipApps: [],
    renewalRequests: [],
    decrees: [],
    auditLog: [],
    adminMessages: [],
    archiveDocs: [],
    archiveRequests: [],
  };
}
