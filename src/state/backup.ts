import { Agenda } from "../immutable/agenda"
import { Discussion } from "../immutable/discussion"
import { Rotation } from "../immutable/rotation"
import { Timekeeping } from "../immutable/timekeeping"
import { Voting } from "../immutable/voting"
import { makeTimeNotification, type StateContainer, type StateContainerSerialization, type TimeNotification } from "./world"
import { List, Map, type RecordOf, fromJS } from "immutable"

export interface PersistenceStore {
    save(id: string, stateKey: string, json: string): Promise<void>
    delete(id: string): Promise<void>
    restore(serializers: List<StateContainerSerialization<any>>): Promise<Map<string, StateContainer<any>>>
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

    async restore(serializers: List<StateContainerSerialization<any>>): Promise<Map<string, StateContainer<any>>> {
        const keysJSON = global.localStorage.getItem(this.idSetKey)
        if (keysJSON === null) {
            return Map()
        }
        var keys: Map<string, string> = JSON.parse(keysJSON)
        return stateContainersFromMap(serializers, keys, global.localStorage.getItem)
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

    async restore(serializers: List<StateContainerSerialization<any>>): Promise<Map<string, StateContainer<any>>> {
        const fileObj = await this.file.json()
        const kv: Map<string, string> = fromJS(fileObj) ?? Map()
        var keys: Map<string, string> = Map()
        if (kv.get(this.idSetKey) !== null) {
            keys = fromJS(JSON.parse(kv.get(this.idSetKey) ?? "{}"))
        }
        return stateContainersFromMap(serializers, keys, id => kv.get(id)) 
    }
}

function stateContainersFromMap(
    serializers: List<StateContainerSerialization<any>>, 
    keys: Map<string, string>, 
    getJSON: (id: string) => string | null | undefined
): Map<string, StateContainer<any>> {
    const serializerMap = serializers.asMutable()
            .groupBy(s => s.stateKey)
            .map(v => v.first())
            .filter(v => v !== undefined)
            .asImmutable()
    var containers: Map<string, StateContainer<any>> = serializerMap
        .map((v) => Map<string, RecordOf<any>>().asMutable()).asMutable()
    keys.forEach((v: string, k: string) => {
        const json = getJSON(k)
        if (json === null || json === undefined) {
            return
        }
        const obj = JSON.parse(json)
        const serializer = serializerMap.get(v)
        const record = serializer?.toRecord(obj)
        if (record) {
            containers.set(v, containers.get(v)?.set(k, record) ?? Map())
        }
    })
    return containers.asImmutable()
}

export class InMemoryStore implements PersistenceStore {
    store: Map<string, string> = Map()

    async save(id: string, stateKey: string, json: string): Promise<void> {
        this.store = this.store.set(id, json)
    }

    async delete(id: string): Promise<void> {
        this.store = this.store.delete(id)
    }

    async restore(serializers: List<StateContainerSerialization<any>>): Promise<Map<string, StateContainer<any>>> {
        throw new Error("InMemoryStore doesn't support restore, only use for testing")
    }
}