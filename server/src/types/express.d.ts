// Ambient type declarations for express when @types/express is not locally installed
declare module 'express' {
  import { IncomingMessage, ServerResponse, Server as HttpServer } from 'node:http';

  export interface Request<P = any, ResBody = any, ReqBody = any, ReqQuery = any> extends IncomingMessage {
    params: P;
    body: ReqBody;
    query: ReqQuery;
    headers: Record<string, string | string[] | undefined>;
    ip?: string;
    ips?: string[];
    method: string;
    url: string;
    originalUrl: string;
    path: string;
    socket: any;
    get(name: string): string | undefined;
    header(name: string): string | undefined;
  }

  export interface Response<ResBody = any> extends ServerResponse {
    status(code: number): this;
    statusCode: number;
    json(body: ResBody): this;
    send(body: any): this;
    sendStatus(code: number): this;
    setHeader(name: string, value: number | string | readonly string[]): this;
    getHeader(name: string): number | string | string[] | undefined;
    redirect(url: string): void;
    redirect(status: number, url: string): void;
    end(cb?: () => void): this;
  }

  export interface NextFunction {
    (err?: any): void;
  }

  export type RequestHandler<P = any, ResBody = any, ReqBody = any, ReqQuery = any> = (
    req: Request<P, ResBody, ReqBody, ReqQuery>,
    res: Response<ResBody>,
    next: NextFunction
  ) => any;

  export type ErrorRequestHandler<P = any, ResBody = any, ReqBody = any, ReqQuery = any> = (
    err: any,
    req: Request<P, ResBody, ReqBody, ReqQuery>,
    res: Response<ResBody>,
    next: NextFunction
  ) => any;

  export interface Router {
    use(...handlers: Array<RequestHandler | ErrorRequestHandler | Router>): this;
    use(prefix: string, ...handlers: Array<RequestHandler | ErrorRequestHandler | Router>): this;
    get(path: string | RegExp, ...handlers: RequestHandler[]): this;
    post(path: string | RegExp, ...handlers: RequestHandler[]): this;
    put(path: string | RegExp, ...handlers: RequestHandler[]): this;
    delete(path: string | RegExp, ...handlers: RequestHandler[]): this;
    patch(path: string | RegExp, ...handlers: RequestHandler[]): this;
    options(path: string | RegExp, ...handlers: RequestHandler[]): this;
    all(path: string | RegExp, ...handlers: RequestHandler[]): this;
    (req: IncomingMessage, res: ServerResponse, next?: NextFunction): void;
  }

  export interface Express extends Router {
    disable(setting: string): this;
    enable(setting: string): this;
    set(setting: string, val: any): this;
    get(setting: string): any;
    get(path: string | RegExp, ...handlers: RequestHandler[]): this;
    listen(port: number, callback?: () => void): HttpServer;
    listen(port: number, host: string, callback?: () => void): HttpServer;
    (req: IncomingMessage, res: ServerResponse): void;
  }

  export interface ExpressStatic {
    (): Express;
    Router(): Router;
    json(options?: any): RequestHandler;
    urlencoded(options?: any): RequestHandler;
  }

  const express: ExpressStatic;
  export function Router(): Router;
  export function json(options?: any): RequestHandler;
  export function urlencoded(options?: any): RequestHandler;
  export default express;
}
