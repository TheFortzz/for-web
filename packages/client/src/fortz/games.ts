/**
 * THEFORTZ — published games metadata (Appwrite). Used by the Discover tab to
 * list games; joining creates a REAL Stoat server via stoat.js.
 */
const ENDPOINT =
  (import.meta.env.VITE_APPWRITE_ENDPOINT as string | undefined) ||
  "https://fra.cloud.appwrite.io/v1";
const PROJECT_ID =
  (import.meta.env.VITE_APPWRITE_PROJECT_ID as string | undefined) ||
  "6a83071d00217ab38269";
const DATABASE_ID =
  (import.meta.env.VITE_APPWRITE_DATABASE_ID as string | undefined) || "fortz_db";
const GAMES_COL =
  (import.meta.env.VITE_APPWRITE_GAMES_COLLECTION_ID as string | undefined) || "games";
const GAMES_BUCKET =
  (import.meta.env.VITE_APPWRITE_GAMES_BUCKET_ID as string | undefined) ||
  (import.meta.env.VITE_APPWRITE_BUCKET_ID as string | undefined) ||
  "games";

export type Game = {
  id: string;
  title: string;
  creator: string;
  genre: string;
  thumbnailUrl: string;
};

function fileUrl(fileId: string): string {
  if (!fileId) return "";
  return `${ENDPOINT}/storage/buckets/${GAMES_BUCKET}/files/${fileId}/view?project=${PROJECT_ID}`;
}

export async function listGames(limit = 60): Promise<Game[]> {
  try {
    const q = encodeURIComponent(
      JSON.stringify([
        { method: "equal", attribute: "status", values: ["live"] },
        { method: "limit", value: limit },
      ]),
    );
    const res = await fetch(
      `${ENDPOINT}/databases/${DATABASE_ID}/collections/${GAMES_COL}/documents?queries=${q}`,
      { headers: { "X-Appwrite-Project": PROJECT_ID } },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      documents?: Record<string, unknown>[];
    };
    return (json.documents || []).map((doc) => {
      const fileId = String(doc.thumbnailFileId ?? doc.thumbnail ?? "");
      return {
        id: String(doc.$id ?? ""),
        title: String(doc.title ?? "Untitled"),
        creator: String(doc.creator ?? ""),
        genre: String(doc.genre ?? ""),
        thumbnailUrl: fileUrl(fileId),
      };
    });
  } catch {
    return [];
  }
}