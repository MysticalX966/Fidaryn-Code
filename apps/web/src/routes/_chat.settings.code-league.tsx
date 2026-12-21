import { createFileRoute } from "@tanstack/react-router";
import { CodeLeagueSettings } from "../components/settings/CodeLeagueSettings";

export const Route = createFileRoute("/_chat/settings/code-league")({
  component: CodeLeagueSettings,
});
