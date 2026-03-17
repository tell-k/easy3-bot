interface SoumuDocument {
  source_type: "wiki" | "ticket";
  source_id: string;
  title: string;
  content: string;
  chunk_index: number;
  embedding: number[];
  url: string;
  updated_at: string;
}

interface SearchResult {
  document: SoumuDocument;
  distance: number;
}
