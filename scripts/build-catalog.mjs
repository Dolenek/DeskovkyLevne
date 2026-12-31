import { createClient } from "@supabase/supabase-js";

const PAGE_SIZE = 1000;

export const createCatalogClient = () => {
  const url = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL ?? process.env.DATABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
};

export const fetchCatalogRows = async (client, table, columns) => {
  const rows = [];
  if (!client) return rows;

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data: page, error } = await client
      .from(table)
      .select(columns)
      .order("product_name_normalized", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    if (!page?.length) return rows;
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
};
