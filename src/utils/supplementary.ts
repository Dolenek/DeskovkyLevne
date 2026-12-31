import type { ProductRow, SupplementaryParameter } from "../types/product";

const displayValue = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(displayValue).filter(Boolean).join(", ");
  if (typeof value !== "object") return String(value).trim();
  const record = value as Record<string, unknown>;
  const preferred = record.value ?? record.val ?? record.text;
  return preferred === undefined ? JSON.stringify(record) : displayValue(preferred);
};

const parameter = (rawName: unknown, rawValue: unknown): SupplementaryParameter | null => {
  if (typeof rawName !== "string") return null;
  const name = rawName.trim().replace(/^\d+\.\s*/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  const value = displayValue(rawValue);
  return name && value ? { name, value } : null;
};

const listParameter = (item: unknown) => {
  if (typeof item === "string") {
    const colon = item.indexOf(":");
    return colon < 0 ? null : parameter(item.slice(0, colon), item.slice(colon + 1));
  }
  if (!item || typeof item !== "object") return null;
  const record = item as Record<string, unknown>;
  return parameter(
    record.name ?? record.label ?? record.key ?? record.title,
    record.value ?? record.val ?? record.text ?? record.data,
  );
};

const parseParameters = (source: string) => {
  try {
    const parsed: unknown = JSON.parse(source);
    if (parsed && typeof parsed === "object") return parsed;
  } catch {
    // Older sellers also supply plain text pairs.
  }
  const fields: Record<string, string> = {};
  for (const line of source.split(/\r?\n|;/)) {
    const separator = line.includes(":") ? line.indexOf(":") : line.indexOf("=");
    if (separator < 0) continue;
    const name = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (name && value) fields[name] = value;
  }
  return fields;
};

export const normalizeSupplementaryParameters = (
  source: ProductRow["supplementary_parameters"],
): SupplementaryParameter[] => {
  const fields = typeof source === "string" ? parseParameters(source) : source;
  if (!fields || typeof fields !== "object") return [];
  const parameters = Array.isArray(fields)
    ? fields.map(listParameter)
    : Object.entries(fields).map(([name, value]) => parameter(name, value));
  return parameters.filter(entry => entry !== null);
};

const categoryKey = (name: string) => name
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, " ")
  .trim();

export const extractCategoryTags = (parameters: SupplementaryParameter[]): string[] => {
  const tags = new Set<string>();
  for (const { name, value } of parameters) {
    if (categoryKey(name) !== "herni kategorie") continue;
    for (const entry of value.split(/[\n,;]/)) {
      const tag = entry.trim();
      if (tag) tags.add(tag);
    }
  }
  return [...tags].sort((left, right) => left.localeCompare(right, "cs"));
};
