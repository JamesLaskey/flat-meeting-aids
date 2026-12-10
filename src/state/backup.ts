import type { Agenda } from "../immutable/agenda"
import type { Discussion } from "../immutable/discussion"
import type { Rotation } from "../immutable/rotation"
import type { Timekeeping } from "../immutable/timekeeping"
import type { Voting } from "../immutable/voting"
import { stateHolderFactory, type StateHolder, type TimeNotification } from "./world"
import { Map, type RecordOf, fromJS } from "immutable"

export interface PersistenceStore {
    save(id: string, stateKey: string, json: string): void
    delete(id: string): void
    restore(): StateHolder
}

export class BrowserPersistenceStore implements PersistenceStore {
    idSetKey = "flatMeetingAidKeys"
    save(id: string, stateKey: string, json: string): void {
        const keysJSON = global.localStorage.getItem(this.idSetKey)
        var keys: Map<string, string> = Map()
        if (keysJSON !== null) {
            keys = JSON.parse(keysJSON)
        }
        keys.set(id, stateKey)
        global.localStorage.setItem(this.idSetKey, JSON.stringify(keys))
        global.localStorage.setItem(id, json)
    }

    delete(id: string): void {
        global.localStorage.removeItem(id)
        const keysJSON = global.localStorage.getItem(this.idSetKey)
        if (keysJSON === null) {
            throw new Error(`${id} was never saved to storage`)
        }
        var keys: Set<string> = JSON.parse(keysJSON)
        keys.delete(id)
        global.localStorage.setItem(this.idSetKey, JSON.stringify(keys))
    }

    restore(): StateHolder {
        let stateHolder: StateHolder = {
            timers: Map(),
            elections: Map(),
            agendas: Map(),
            rotations: Map(),
            meetingChains: Map(),
            discussions: Map()
        }
        const keysJSON = global.localStorage.getItem(this.idSetKey)
        if (keysJSON === null) {
            return stateHolder
        }
        var keys: Map<string, string> = JSON.parse(keysJSON)
        return stateHolderFromMap(keys, global.localStorage.getItem)
    }
}

export class FileStorage implements PersistenceStore {
    file: Bun.BunFile
    constructor (fileName: string) {
        this.file = Bun.file(fileName)
    }
    save(id: string, stateKey: string, json: string): void {
    }
    delete(id: string): void {
    }
    restore(): StateHolder {
        return stateHolderFactory()
    }
}

function stateHolderFromMap(keys: Map<string, string>, getJSON: (id: string) => string | null): StateHolder {
    var timers: Map<string, RecordOf<TimeNotification>> = Map()
    timers = timers.asMutable()
    var elections: Map<string, RecordOf<Voting.Election>> = Map()
    elections = elections.asMutable()
    var agendas: Map<string, RecordOf<Agenda.Agenda>> = Map()
    agendas = agendas.asMutable()
    var rotations: Map<string, RecordOf<Rotation.Rotation>> = Map()
    rotations = rotations.asMutable()
    var meetingChains: Map<string, RecordOf<Timekeeping.Meeting.TimerChain>> = Map()
    meetingChains = meetingChains.asMutable()
    var discussions: Map<string, RecordOf<Discussion.DiscussionQueue>> = Map()
    discussions = discussions.asMutable()
    keys.forEach((v: string, k: string) => {
        const json = getJSON(k)
        if (json === null) {
            return
        }
        const obj = JSON.parse(json)
        switch (k) {
            case "timers":
                timers = timers.set(k, fromJS(obj))
                break;
            case "elections":
                elections = elections.set(k, obj)
                break;
            case "agendas":
                agendas = agendas.set(k, obj)
                break;
            case "rotations":
                rotations = rotations.set(k, obj)
                break;
            case "meetingChains":
                meetingChains = meetingChains.set(k, obj)
                break;
            case "discussions":
                discussions = discussions.set(k, obj)
                break;
            default:
                break;
        }
    })
    return stateHolderFactory({
        timers: timers.asImmutable(),
        elections: elections.asImmutable(),
        agendas: agendas.asImmutable(),
        rotations: rotations.asImmutable(),
        meetingChains: meetingChains.asImmutable(),
        discussions: discussions.asImmutable(),
    })
}

export class InMemoryStore implements PersistenceStore {
    store: Map<string, string> = Map()

    save(id: string, stateKey: string, json: string): void {
        this.store = this.store.set(id, json)
    }

    delete(id: string): void {
        this.store = this.store.delete(id)
    }

    restore(): StateHolder {
        throw new Error("InMemoryStore doesn't support restore, only use for testing")
    }
}