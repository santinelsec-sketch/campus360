export type EstablishmentType = 'COLLEGE' | 'LYCEE';

export interface Establishment {
  id: string;
  name: string;
  type: EstablishmentType;
  address?: string | null;
  phone?: string | null;
  school_year?: string | null;
  owner_user_id: string;
  created_at: Date;
  updated_at: Date;
}

export interface CreateEstablishmentDTO {
  name: string;
  type: EstablishmentType;
  address?: string;
  phone?: string;
  school_year?: string;
}

export interface UpdateEstablishmentDTO {
  name?: string;
  type?: EstablishmentType;
  address?: string;
  phone?: string;
  school_year?: string;
}
