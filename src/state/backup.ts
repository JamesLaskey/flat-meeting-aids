import { Agenda } from "../immutable/agenda"
import { Discussion } from "../immutable/discussion"
import { Rotation } from "../immutable/rotation"
import { Timekeeping } from "../immutable/timekeeping"
import { Voting } from "../immutable/voting"
import { makeTimeNotification, stateHolderFactory, type StateHolder, type TimeNotification } from "./world"
import { Map, type RecordOf, fromJS } from "immutable"

export interface PersistenceStore {
    save(id: string, stateKey: string, json: string): Promise<void>
    delete(id: string): Promise<void>
    restore(): Promise<RecordOf<StateHolder>>
}

export class BrowserPersistenceStore implements PersistenceStore {
    idSetKey = "flatMeetingAidKeys"
    async save(id: string, stateKey: string, json: string): Promise<void> {
        const keysJSON = global.localStorage.getItem(this.idSetKey)
        var keys: Map<string, string> = Map()
        if (keysJSON !== null) {
            keys = JSON.parse(keysJSON)
        }
        keys.set(id, stateKey)
        global.localStorage.setItem(this.idSetKey, JSON.stringify(keys))
        global.localStorage.setItem(id, json)
    }

    async delete(id: string): Promise<void> {
        global.localStorage.removeItem(id)
        const keysJSON = global.localStorage.getItem(this.idSetKey)
        if (keysJSON === null) {
            throw new Error(`${id} was never saved to storage`)
        }
        var keys: Set<string> = JSON.parse(keysJSON)
        keys.delete(id)
        global.localStorage.setItem(this.idSetKey, JSON.stringify(keys))
    }

    async restore(): Promise<RecordOf<StateHolder>> {
        const keysJSON = global.localStorage.getItem(this.idSetKey)
        if (keysJSON === null) {
            return stateHolderFactory()
        }
        var keys: Map<string, string> = JSON.parse(keysJSON)
        return stateHolderFromMap(keys, global.localStorage.getItem)
    }
}

export class FileStorage implements PersistenceStore {
    idSetKey = "flatMeetingAidKeys"
    file: Bun.BunFile
    constructor (fileName: string) {
        this.file = Bun.file(fileName, {})
    }
    async save(id: string, stateKey: string, json: string): Promise<void> {
        const fileObj = await this.file.json()
        const kv: Map<string, string> = fromJS(fileObj) ?? Map()
        var keys: Map<string, string> = Map()
        if (kv.get(this.idSetKey) !== null) {
            keys = fromJS(JSON.parse(kv.get(this.idSetKey) ?? "{}"))
        }
        keys = keys.set(id, stateKey)
        await this.file.write(JSON.stringify(
            kv.withMutations(m => {
                m.set(this.idSetKey, JSON.stringify(keys.toJSON()))
                m.set(id, json)
            }).toJSON()
        ))
    }
    async delete(id: string): Promise<void> {
        const fileObj = await this.file.json()
        const kv: Map<string, string> = fromJS(fileObj) ?? Map()
        var keys: Map<string, string> = Map()
        if (kv.get(this.idSetKey) !== null) {
            keys = fromJS(JSON.parse(kv.get(this.idSetKey) ?? "{}"))
        }
        keys = keys.delete(id)
        await this.file.write(JSON.stringify(
            kv.withMutations(m => {
                m.set(this.idSetKey, JSON.stringify(keys.toJSON()))
                m.delete(id)
            }).toJSON()
        ))
    }
    async restore(): Promise<RecordOf<StateHolder>> {
        const fileObj = await this.file.json()
        const kv: Map<string, string> = fromJS(fileObj) ?? Map()
        var keys: Map<string, string> = Map()
        if (kv.get(this.idSetKey) !== null) {
            keys = fromJS(JSON.parse(kv.get(this.idSetKey) ?? "{}"))
        }
        return stateHolderFromMap(keys, id => kv.get(id)) 
    }
}

function stateHolderFromMap(keys: Map<string, string>, getJSON: (id: string) => string | null | undefined): RecordOf<StateHolder> {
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
        if (json === null || json === undefined) {
            return
        }
        const obj = JSON.parse(json)
        switch (v) {
            case "timers":
                timers = timers.set(k, makeTimeNotification(fromJS(obj)))
                break;
            case "elections":
                elections = elections.set(k, Voting.electionFactory(fromJS(obj)))
                break;
            case "agendas":
                agendas = agendas.set(k, Agenda.makeAgenda(fromJS(obj)))
                break;
            case "rotations":
                rotations = rotations.set(k, Rotation.rotationFactory(fromJS(obj)))
                break;
            case "meetingChains":
                meetingChains = meetingChains.set(k, Timekeeping.Meeting.factory(fromJS(obj)))
                break;
            case "discussions":
                discussions = discussions.set(k, Discussion.makeDiscussionQueue(fromJS(obj)))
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

    async save(id: string, stateKey: string, json: string): Promise<void> {
        this.store = this.store.set(id, json)
    }

    async delete(id: string): Promise<void> {
        this.store = this.store.delete(id)
    }

    async restore(): Promise<RecordOf<StateHolder>> {
        throw new Error("InMemoryStore doesn't support restore, only use for testing")
    }
}