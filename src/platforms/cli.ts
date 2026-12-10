import { type RecordOf, List, Map } from "immutable";
import { InMemAccess, type AccessSystem } from "../access";
import { FileStorage, type PersistenceStore } from "../state/backup";
import { stateHolderFactory, type Broadcast, type Logger, type StateHolder, type TimeNotification, type World, type WorldUpdates } from "../state/world";
import { Voting } from '../immutable/voting'
import { $ } from "bun";
import { Commands } from "../state/commands";
import { createParticipant, type Participant } from "../participants";
import { parseArgs } from "util";

Commands.registerCreateCommand(
        Voting.createElection, 
        "election_create", 
        json => [
            crypto.randomUUID(), 
            json.type ?? "majority",
            List(json.options),
            json.areBallotsSecret ?? false,
            new Voting.DefaultSalter(),
        ],
        "elections",
    )

class TermBroadcast implements Broadcast {
    send(json: string): void {
    }
}

class TerminalLogger implements Logger {
    log(msg: string): void {
        console.log(msg)
    }
}

const defaultPersistenceFile = "/tmp/flatmeetingaid.json"
class CliWorld implements World {
    state: RecordOf<StateHolder> = stateHolderFactory()
    access: AccessSystem = new InMemAccess();
    storage: PersistenceStore = new FileStorage(defaultPersistenceFile);
    broadcast: TermBroadcast = new TermBroadcast();
    logger: TerminalLogger = new TerminalLogger;

    applyUpdate(updates: RecordOf<WorldUpdates>): void {
        for (const t of updates.startTimers) {
            $`sleep ${t.duration.total("seconds")}; echo ${t.result}`
        }
    }
}

function routeCli(args: {command?: string, actOn?: string, argsJSON?: string}) {
    const world = new CliWorld()
    const adminActor = createParticipant("admin")
    world.access.check = (p: Participant, request: any) => {
        return true
    }
    if (!args.command) {
        console.log("must include command")
        return
    }
    try {
        const payload: Commands.Payload = {
            command: args.command,
            actOnId: args.actOn ?? "",
            args: args.argsJSON ?? "",
        }
        console.log(Commands.execute(world, adminActor, JSON.stringify(payload)))
    } catch (e) {
        console.log(e)
    }
}

const { values, positionals } = parseArgs({
  args: Bun.argv,
  options: {
    command: {
      type: "string",
    },
    actOnId: {
      type: "string",
    },
    argsJSON: {
      type: "string",
    },
  },
  strict: true,
  allowPositionals: true,
});

routeCli(values)