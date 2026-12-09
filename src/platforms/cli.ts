import { type RecordOf, List, Map } from "immutable";
import { InMemAccess, type AccessSystem } from "../state/access";
import { FileStorage, type PersistenceStore } from "../state/backup";
import { AccessObserver, BroadcastObserver, LoggerObserver, StorageObserver, type Broadcast, type Logger, type StateContainer, type World, type WorldUpdateObserver, type WorldUpdates } from "../state/world";
import '../immutable/voting'
import { $ } from "bun";
import { Commands } from "../state/commands";
import { createParticipant, type Participant } from "../immutable/participants";
import { parseArgs } from "util";
import { Voting } from "../immutable/voting";

class TermBroadcast implements Broadcast {
    childProc: Bun.Subprocess;
    constructor(childProc: Bun.Subprocess) {
        this.childProc = childProc
    }
    async send(json: string): Promise<void> {
        this.childProc.send(json)
    }
}

class TerminalLogger implements Logger {
    log(msg: string): void {
        console.log(msg)
    }
}

const defaultPersistenceFile = "src/platforms/filebackup.json"
class HostCliWorld implements World {
    constructor(childProc: Bun.Subprocess) {
        this.broadcast = new TermBroadcast(childProc)
        this.observers = [
            new AccessObserver(this.access),
            new LoggerObserver(this.logger),
            new StorageObserver(this.storage),
            new BroadcastObserver(this.broadcast),
        ]
    }
    state: Map<string, StateContainer<any>> = Map()
    storage: PersistenceStore = new FileStorage(defaultPersistenceFile);
    access: AccessSystem = new InMemAccess();
    broadcast: TermBroadcast;
    logger: TerminalLogger = new TerminalLogger;
    observers: WorldUpdateObserver[];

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

class ClientCliWorld implements World {
    constructor() {
        const rejectAllAccess = new InMemAccess()
        rejectAllAccess.check = (p: Participant, requestFn: string): boolean => {
            console.log("Clients shouldn't be receiving traffic")
            return false
        }
        this.observers = [
            new AccessObserver(rejectAllAccess)
        ]
    }
    state: Map<string, StateContainer<any>> = Map()
    observers: WorldUpdateObserver[];
    applyUpdate(updates: RecordOf<WorldUpdates>): void {
        throw new Error("Method not implemented.");
    }
}

async function routeCli(args: {command?: string, actOnId?: string, argsJSON?: string}) {
    
}

const { values, positionals } = parseArgs({
  args: Bun.argv,
  options: {
    runAs: {
      type: "string",
      default: "host",
    },
  },
  strict: true,
  allowPositionals: true,
});

async function main() {
    if (values.runAs === "host") {
        const childProc = Bun.spawn(["bun", positionals[1]!, "--runAs", "client"], {
            ipc(message, childProc) {
                console.log(`client proc response ${message}`)
            }
        })
        const prompt = "> ";
        process.stdout.write(prompt);

        const world = new HostCliWorld(childProc)
        await world.setUp()
        const adminActor = createParticipant("admin")
        world.access.check = (p: Participant, request: any) => {
            return true
        }
        

        for await (const line of console) {
            const input = line.trim();

            if (input === "exit" || input === "quit") {
                break;
            }
            const splitStr = input.split(' ', 3)
            if (splitStr.length !== 3) {
                process.stdout.write("Must be exactly of form 'command' 'actOnId' 'argsJSON'");
                continue
            }

            try {
                const payload: Commands.Payload = {
                    command: splitStr[0]!,
                    actOnId: splitStr[1]!,
                    args: splitStr[2]!,
                }
                console.log(payload)
                console.log(await Commands.execute(world, adminActor, JSON.stringify(payload)))
            } catch (e) {
                console.log(e)
            }

            process.stdout.write(prompt);
        }
    } else {
        process.on("message", message => {
            process.send(`child process received ${message}`)
        })
    }
}
main()