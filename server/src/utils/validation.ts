import { Request, Response, NextFunction } from 'express';
import { ValidationError } from '../middleware/error-handler';

export interface ValidationErrorDetail {
  field: string;
  message: string;
}

export interface ValidationResult<T> {
  success: boolean;
  data?: T;
  errors?: ValidationErrorDetail[];
}

export abstract class Schema<T = any> {
  abstract parse(value: unknown, path?: string): ValidationResult<T>;

  optional(): OptionalSchema<T> {
    return new OptionalSchema<T>(this);
  }
}

export class OptionalSchema<T> extends Schema<T | undefined> {
  constructor(public readonly inner: Schema<T>) {
    super();
  }

  parse(value: unknown, path = ''): ValidationResult<T | undefined> {
    if (value === undefined || value === null || value === '') {
      return { success: true, data: undefined };
    }
    return this.inner.parse(value, path);
  }
}

export class StringSchema extends Schema<string> {
  public minLength?: number;
  public maxLength?: number;
  public isEmail = false;
  public isUuid = false;
  public allowedValues?: string[];
  public pattern?: RegExp;
  public doTrim = true;
  public doLowerCase = false;

  trim(enable = true): this {
    this.doTrim = enable;
    return this;
  }

  toLowerCase(enable = true): this {
    this.doLowerCase = enable;
    return this;
  }

  min(length: number): this {
    this.minLength = length;
    return this;
  }

  max(length: number): this {
    this.maxLength = length;
    return this;
  }

  email(): this {
    this.isEmail = true;
    this.doLowerCase = true;
    return this;
  }

  uuid(): this {
    this.isUuid = true;
    return this;
  }

  enum(values: readonly string[]): this {
    this.allowedValues = [...values];
    return this;
  }

  regex(pattern: RegExp): this {
    this.pattern = pattern;
    return this;
  }

  parse(value: unknown, path = 'field'): ValidationResult<string> {
    if (typeof value !== 'string') {
      return {
        success: false,
        errors: [{ field: path, message: `Le champ doit être une chaîne de caractères` }],
      };
    }

    let result = this.doTrim ? value.trim() : value;
    if (this.doLowerCase) {
      result = result.toLowerCase();
    }

    if (this.minLength !== undefined && result.length < this.minLength) {
      return {
        success: false,
        errors: [{ field: path, message: `Longueur minimale de ${this.minLength} caractères requise` }],
      };
    }

    if (this.maxLength !== undefined && result.length > this.maxLength) {
      return {
        success: false,
        errors: [{ field: path, message: `Longueur maximale de ${this.maxLength} caractères autorisée` }],
      };
    }

    if (this.isEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(result)) {
        return {
          success: false,
          errors: [{ field: path, message: `Adresse email invalide` }],
        };
      }
    }

    if (this.isUuid) {
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(result)) {
        return {
          success: false,
          errors: [{ field: path, message: `Format d'identifiant UUID invalide` }],
        };
      }
    }

    if (this.allowedValues && !this.allowedValues.includes(result)) {
      return {
        success: false,
        errors: [{
          field: path,
          message: `Valeur non autorisée. Valeurs valides : ${this.allowedValues.join(', ')}`,
        }],
      };
    }

    if (this.pattern && !this.pattern.test(result)) {
      return {
        success: false,
        errors: [{ field: path, message: `Format non conforme` }],
      };
    }

    return { success: true, data: result };
  }
}

export class NumberSchema extends Schema<number> {
  public minVal?: number;
  public maxVal?: number;
  public isInt = false;

  min(min: number): this {
    this.minVal = min;
    return this;
  }

  max(max: number): this {
    this.maxVal = max;
    return this;
  }

  int(): this {
    this.isInt = true;
    return this;
  }

  parse(value: unknown, path = 'field'): ValidationResult<number> {
    let num: number;
    if (typeof value === 'number') {
      num = value;
    } else if (typeof value === 'string' && value.trim() !== '') {
      num = Number(value);
    } else {
      return {
        success: false,
        errors: [{ field: path, message: `Le champ doit être un nombre valide` }],
      };
    }

    if (Number.isNaN(num)) {
      return {
        success: false,
        errors: [{ field: path, message: `Le champ doit être un nombre valide` }],
      };
    }

    if (this.isInt && !Number.isInteger(num)) {
      return {
        success: false,
        errors: [{ field: path, message: `Le champ doit être un entier` }],
      };
    }

    if (this.minVal !== undefined && num < this.minVal) {
      return {
        success: false,
        errors: [{ field: path, message: `Valeur minimale autorisée : ${this.minVal}` }],
      };
    }

    if (this.maxVal !== undefined && num > this.maxVal) {
      return {
        success: false,
        errors: [{ field: path, message: `Valeur maximale autorisée : ${this.maxVal}` }],
      };
    }

    return { success: true, data: num };
  }
}

export class BooleanSchema extends Schema<boolean> {
  parse(value: unknown, path = 'field'): ValidationResult<boolean> {
    if (typeof value === 'boolean') {
      return { success: true, data: value };
    }
    if (typeof value === 'string') {
      const lower = value.trim().toLowerCase();
      if (lower === 'true' || lower === '1') return { success: true, data: true };
      if (lower === 'false' || lower === '0') return { success: true, data: false };
    }
    return {
      success: false,
      errors: [{ field: path, message: `Le champ doit être un booléen (true/false)` }],
    };
  }
}

export class ObjectSchema<T extends Record<string, any>> extends Schema<T> {
  constructor(
    public readonly shape: { [K in keyof T]: Schema<T[K]> },
    public readonly allowUnknown = false
  ) {
    super();
  }

  parse(value: unknown, path = ''): ValidationResult<T> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {
        success: false,
        errors: [{ field: path || 'body', message: `Un objet JSON est attendu` }],
      };
    }

    const obj = value as Record<string, unknown>;
    const errors: ValidationErrorDetail[] = [];
    const result: Record<string, any> = {};

    for (const key of Object.keys(this.shape)) {
      const fieldPath = path ? `${path}.${key}` : key;
      const fieldSchema = this.shape[key];
      const fieldVal = obj[key];

      const validation = fieldSchema.parse(fieldVal, fieldPath);
      if (!validation.success) {
        if (validation.errors) {
          errors.push(...validation.errors);
        }
      } else {
        if (validation.data !== undefined) {
          result[key] = validation.data;
        }
      }
    }

    if (!this.allowUnknown) {
      const knownKeys = new Set(Object.keys(this.shape));
      for (const key of Object.keys(obj)) {
        if (!knownKeys.has(key)) {
          errors.push({
            field: path ? `${path}.${key}` : key,
            message: `Champ non reconnu ou non autorisé : ${key}`,
          });
        }
      }
    }

    if (errors.length > 0) {
      return { success: false, errors };
    }

    return { success: true, data: result as T };
  }
}

export const v = {
  string: () => new StringSchema(),
  number: () => new NumberSchema(),
  boolean: () => new BooleanSchema(),
  object: <T extends Record<string, any>>(shape: { [K in keyof T]: Schema<T[K]> }) =>
    new ObjectSchema<T>(shape),
  optional: <T>(schema: Schema<T>) => schema.optional(),
};

/**
 * Middleware de validation du body
 */
export function validateBody<T extends Record<string, any>>(schema: Schema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.parse(req.body, 'body');
    if (!result.success) {
      next(new ValidationError('Erreur de validation du corps de la requête', result.errors));
      return;
    }
    req.body = result.data;
    next();
  };
}

/**
 * Middleware de validation des query params
 */
export function validateQuery<T extends Record<string, any>>(schema: Schema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.parse(req.query, 'query');
    if (!result.success) {
      next(new ValidationError('Paramètres de requête non valides', result.errors));
      return;
    }
    req.query = result.data;
    next();
  };
}

/**
 * Middleware de validation des route params
 */
export function validateParams<T extends Record<string, any>>(schema: Schema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.parse(req.params, 'params');
    if (!result.success) {
      next(new ValidationError('Paramètres de route non valides', result.errors));
      return;
    }
    req.params = result.data;
    next();
  };
}
