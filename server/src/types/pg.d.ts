// Ambient type declarations for pg when @types/pg is not locally installed
declare module 'pg' {
  import { EventEmitter } from 'node:events';

  export interface PoolConfig {
    connectionString?: string;
    user?: string;
    password?: string;
    host?: string;
    port?: number;
    database?: string;
    ssl?: boolean | object;
    max?: number;
    min?: number;
    idleTimeoutMillis?: number;
    connectionTimeoutMillis?: number;
  }

  export interface QueryResultRow {
    [column: string]: any;
  }

  export interface QueryResult<R extends QueryResultRow = any> {
    rows: R[];
    command: string;
    rowCount: number | null;
    oid: number;
    fields: any[];
  }

  export interface PoolClient extends EventEmitter {
    query<R extends QueryResultRow = any>(queryText: string, values?: any[]): Promise<QueryResult<R>>;
    release(err?: Error | boolean): void;
  }

  export class Pool extends EventEmitter {
    constructor(config?: PoolConfig);
    query<R extends QueryResultRow = any>(queryText: string, values?: any[]): Promise<QueryResult<R>>;
    connect(): Promise<PoolClient>;
    end(): Promise<void>;
    totalCount: number;
    idleCount: number;
    waitingCount: number;
  }

  export namespace pg {
    export type { PoolConfig, QueryResultRow, QueryResult, PoolClient };
    export { Pool };
  }

  const defaultExport: {
    Pool: typeof Pool;
  };

  export default defaultExport;
}
