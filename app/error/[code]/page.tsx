"use client";

import { useParams } from "next/navigation";
import { ErrorView } from "@/components/crm/error-view";

export default function ErrorPage() {
  const { code } = useParams<{ code: string }>();
  return <ErrorView code={code} />;
}
