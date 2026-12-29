import { GenreClient } from "@/components/ListPages";

export default async function GenrePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GenreClient id={id} />;
}
