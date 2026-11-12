import { createFileRoute } from "@tanstack/react-router";
import { handleApi } from "@/lib/sleet/rest.server";

const handle = ({ request }: { request: Request }) => handleApi(request);

export const Route = createFileRoute("/api/v1/$")({
  server: {
    handlers: {
      GET: handle,
      POST: handle,
      PATCH: handle,
      DELETE: handle,
      OPTIONS: handle,
    },
  },
});
