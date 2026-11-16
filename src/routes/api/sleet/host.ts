import { createFileRoute } from "@tanstack/react-router";
import { handleHostProbe } from "@/lib/sleet/host.server";

const handle = ({ request }: { request: Request }) => handleHostProbe(request);

export const Route = createFileRoute("/api/sleet/host")({
  server: {
    handlers: {
      GET: handle,
    },
  },
});
