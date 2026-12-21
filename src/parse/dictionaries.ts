// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
// Keyword dictionaries for the rule-based card parser. Generic, not org-specific; extend freely.

export const TITLE_WORDS = [
  'ceo', 'cto', 'cfo', 'coo', 'cmo', 'cio', 'ciso', 'cso', 'chro', 'md', 'vp', 'svp', 'evp', 'avp', 'gm', 'agm', 'dgm',
  'founder', 'co-founder', 'cofounder', 'owner', 'proprietor', 'partner', 'principal', 'chairman', 'chairperson', 'president',
  'director', 'manager', 'head', 'lead', 'leader', 'officer', 'executive', 'engineer', 'developer', 'architect', 'consultant',
  'analyst', 'specialist', 'associate', 'advisor', 'adviser', 'coordinator', 'administrator', 'admin', 'supervisor',
  'representative', 'rep', 'sales', 'marketing', 'business', 'development', 'operations', 'chief', 'senior', 'sr', 'jr',
  'junior', 'assistant', 'deputy', 'trainee', 'intern', 'designer', 'scientist', 'researcher', 'accountant', 'auditor',
  'advocate', 'lawyer', 'attorney', 'doctor', 'surgeon', 'professor', 'lecturer', 'teacher', 'agent', 'broker', 'strategist',
  'controller', 'secretary', 'treasurer', 'trustee', 'member', 'board', 'regional', 'national', 'global', 'country',
  'territory', 'key account', 'account', 'relationship', 'product', 'project', 'program', 'programme', 'hr', 'it', 'qa',
  // v0.21: more C-level short forms and job words seen on real cards
  'vice', 'general', 'cpo', 'cbo', 'cro', 'cdo', 'cxo', 'compliance', 'audit'
];

export const COMPANY_WORDS = [
  'pvt', 'pvt.', 'private', 'ltd', 'ltd.', 'limited', 'llp', 'llc', 'l.l.c', 'inc', 'inc.', 'corp', 'corporation', 'co.',
  'company', 'gmbh', 'ag', 'plc', 'sa', 'bv', 'pte', 'pty', 'fze', 'fzco', 'fz-llc', 'group', 'holdings', 'industries',
  'enterprises', 'enterprise', 'solutions', 'technologies', 'technology', 'tech', 'systems', 'services', 'consulting',
  'consultancy', 'consultants', 'associates', 'labs', 'laboratories', 'ventures', 'capital', 'partners', 'bank', 'finance',
  'financial', 'insurance', 'infotech', 'infosystems', 'software', 'global', 'international', 'exports', 'imports',
  'traders', 'trading', 'logistics', 'pharma', 'pharmaceuticals', 'healthcare', 'hospital', 'clinic', 'foundation',
  'trust', 'society', 'university', 'college', 'institute', 'academy', 'school', 'agency', 'studio', 'media', 'network',
  'networks', 'communications', 'motors', 'automobiles', 'realty', 'builders', 'constructions', 'infra', 'energy',
  'power', 'foods', 'textiles', 'chemicals', 'electronics', 'engineering', 'manufacturing', 'products', 'store', 'mart'
];

export const ADDRESS_WORDS = [
  'road', 'rd', 'street', 'st', 'avenue', 'ave', 'lane', 'ln', 'marg', 'nagar', 'sector', 'sec', 'phase', 'block', 'plot',
  'floor', 'flr', 'suite', 'ste', 'unit', 'building', 'bldg', 'tower', 'towers', 'complex', 'park', 'plaza', 'chowk',
  'colony', 'enclave', 'vihar', 'bagh', 'puram', 'layout', 'cross', 'main', 'highway', 'hwy', 'boulevard', 'blvd',
  'drive', 'dr.', 'court', 'ct', 'square', 'sq', 'estate', 'industrial', 'area', 'near', 'opp', 'opposite', 'behind',
  'p.o.', 'po box', 'p.o. box', 'district', 'dist', 'tehsil', 'village', 'city', 'state', 'pin', 'pincode', 'zip',
  'india', 'usa', 'u.s.a', 'uk', 'uae', 'singapore', 'germany', 'australia', 'canada', 'house', 'no.', '#'
];

export const DEPARTMENT_WORDS = ['department', 'dept', 'division', 'team', 'unit', 'practice', 'vertical'];

export const PHONE_LABELS: [RegExp, 'mobile' | 'work' | 'fax' | 'other'][] = [
  [/\b(m|mob|mobile|cell|c|hp|whatsapp|wa)\b\.?\s*[:.]?/i, 'mobile'],
  [/\b(fax|f)\b\.?\s*[:.]?/i, 'fax'],
  [/\b(t|tel|telephone|ph|phone|o|off|office|direct|d|dir|board|landline|w|work)\b\.?\s*[:.]?/i, 'work']
];
