import { createFileRoute } from "@tanstack/react-router";
import { handleResolve } from "@/lib/sleet/resolve.server";

const handle = ({ request }: { request: Request }) => handleResolve(request);

export const Route = createFileRoute("/r/$slug")({
  server: {
    handlers: {
      GET: handle,
      POST: handle,
    },
  },
});
