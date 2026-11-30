import { ErrorView } from "@/components/crm/error-view";

/** Unknown routes get the app's own 404, not Next's default page. */
export default function NotFound() {
  return <ErrorView code="404" />;
}
