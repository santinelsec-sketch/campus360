import { v } from '../utils/validation';

export const createEstablishmentSchema = v.object({
  name: v.string().min(2).max(255),
  type: v.string().enum(['COLLEGE', 'LYCEE']),
  address: v.optional(v.string().max(500)),
  phone: v.optional(v.string().max(50)),
  school_year: v.optional(v.string().max(20)),
});

export const updateEstablishmentSchema = v.object({
  name: v.optional(v.string().min(2).max(255)),
  type: v.optional(v.string().enum(['COLLEGE', 'LYCEE'])),
  address: v.optional(v.string().max(500)),
  phone: v.optional(v.string().max(50)),
  school_year: v.optional(v.string().max(20)),
});
