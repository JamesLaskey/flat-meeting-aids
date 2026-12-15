import { type RecordOf, List, Map } from "immutable";
import { InMemAccess, type AccessSystem } from "../state/access";
import { FileStorage, type PersistenceStore } from "../state/backup";
import { type Broadcast, type Logger, type StateContainer, type World, type WorldUpdates } from "../state/world";
import '../immutable/voting'
import { $ } from "bun";
import { Commands } from "../state/commands";
import { createParticipant, type Participant } from "../immutable/participants";
import { parseArgs } from "util";
import { Voting } from "../immutable/voting";

class TermBroadcast implements Broadcast {
    send(json: string): void {
    }
}

class TerminalLogger implements Logger {
    log(msg: string): void {
        console.log(msg)
    }
}

const defaultPersistenceFile = "src/platforms/filebackup.json"
class CliWorld implements World {
    state: Map<string, StateContainer<any>> = Map()
    access: AccessSystem = new InMemAccess();
    storage: PersistenceStore = new FileStorage(defaultPersistenceFile);
    broadcast: TermBroadcast = new TermBroadcast();
    logger: TerminalLogger = new TerminalLogger;

    serializers = List([Voting.serializer])
    async setUp(): Promise<void> {
        this.state = await this.storage.restore(this.serializers)
    }

    applyUpdate(updates: RecordOf<WorldUpdates>): void {
        for (const t of updates.startTimers) {
            $`sleep ${t.duration.total("seconds")}; echo ${t.result}`
        }
    }
}

async function routeCli(args: {command?: string, actOnId?: string, argsJSON?: string}) {
    const world = new CliWorld()
    await world.setUp()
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
            actOnId: args.actOnId ?? "",
            args: args.argsJSON ?? "",
        }
        console.log(await Commands.execute(world, adminActor, JSON.stringify(payload)))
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