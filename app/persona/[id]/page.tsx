import { PersonaClient } from "@/components/ListPages";

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PersonaClient id={id} />;
}
