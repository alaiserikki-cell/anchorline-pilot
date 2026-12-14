import { PGlite } from "@electric-sql/pglite";
export const pg = new PGlite();
export function neon(_url: string) {
  return {
    query: async (text: string, params: any[] = []) => {
      const r = await pg.query(text, params);
      return r.rows;
    },
  };
}
