// The parts of REDnode's "rednode" package this service uses, from its own types. REDnode gives the package
// at run time; it is not on npm.

declare module "rednode" {
  export const kernel: {
    bridge(): Promise<{ version: string | null; call(method: string, params?: Record<string, unknown>): Promise<unknown> }>;
  };
  export const service: {
    /** Inside a service function: aborts when the caller gives up or its time runs out. */
    signal(): AbortSignal | null;
    /** Inside a service function: who is calling. */
    caller(): { id?: string; name?: string; assistant?: string } | null;
  };
}
