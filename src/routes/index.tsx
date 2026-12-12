import { createFileRoute } from "@tanstack/react-router";
import novaCss from "../nova/style.css?url";
import App from "../nova/App";

// Nova is a fully client-side chat app (session, theme and realtime live in the browser).
export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Wavelo" },
      { name: "description", content: "Wavelo — chat with friends in DMs and community spaces." },
      { property: "og:title", content: "Wavelo" },
      { property: "og:description", content: "Wavelo — chat with friends in DMs and community spaces." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "stylesheet", href: novaCss }],
  }),
  component: App,
});
