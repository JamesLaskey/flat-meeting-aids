import { Commands } from "../state/commands";
import { createParticipant, participantSerializer } from "./participants";

Commands.registerCreateCommand(
    createParticipant,
    "participant_create",
    json => [
        json.name,
        json.roles ?? [],
        crypto.randomUUID(),
    ],
    participantSerializer.stateKey
)