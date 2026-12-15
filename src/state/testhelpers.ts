import { type RecordOf, List, Map } from 'immutable';
import type { AccessSystem, Capability } from './access';
import { type Broadcast, type Logger, type StateContainer, type StateContainerSerialization, type World, type WorldUpdates } from './world'
import type { Participant, Role } from '../immutable/participants';
import type { PersistenceStore } from './backup';
import { Voting } from '../immutable/voting';

export class FakeAccessSystem implements AccessSystem {
    allow = true
    addParticipant(p: Participant): void {
        throw new Error('Method not implemented.');
    }
    check(p: Participant, requestFn: any): Boolean {
        return this.allow
    }
    requiredCap(requestFn: any): Capability | undefined {
        throw new Error('Method not implemented.');
    }
    registerCapability(capName: string, fns: Set<any>): Boolean {
        throw new Error('Method not implemented.');
    }
    getCapabilities(p: Participant): Array<string> {
        throw new Error('Method not implemented.');
    }
    giveCapability(p: Participant, capName: string): Boolean {
        throw new Error('Method not implemented.');
    }
    retractCapability(p: Participant, capName: string): Boolean {
        throw new Error('Method not implemented.');
    }
    registerRole(r: Role, caps: Set<string>): Boolean {
        throw new Error('Method not implemented.');
    }
    rolesToCapabilities(r: Role): Set<string> {
        throw new Error('Method not implemented.');
    }
    getRoles(p: Participant): Array<Role> {
        throw new Error('Method not implemented.');
    }
    giveRole(p: Participant, r: Role): Boolean {
        throw new Error('Method not implemented.');
    }
    retractRole(p: Participant, r: Role): Boolean {
        throw new Error('Method not implemented.');
    }
}

export class FakePersistenceStore implements PersistenceStore { 
    saved = ["", ""]
    deleted = ""
    async save(id: string, stateKey: string, json: string): Promise<void> {
        this.saved = [id, json]
    }
    async delete(id: string): Promise<void> {
        this.deleted = id
    }
    restore(serializers: List<StateContainerSerialization<any>>): Promise<Map<string, StateContainer<any>>> {
        throw new Error('Method not implemented.');
    }
}

export class FakeBroadcast implements Broadcast {
    broadcast = ""
    send(json: string): Error | undefined {
        this.broadcast = json
        return undefined
    }
}

export class FakeWorld implements World {
    constructor(fakeAccess: FakeAccessSystem, fakePersist: FakePersistenceStore, fakeBroadcast: FakeBroadcast) {
        this.access = fakeAccess
        this.storage = fakePersist
        this.broadcast = fakeBroadcast

        this.state = this.state.set(Voting.serializer.stateKey, Map())
    }
    state = Map<string, StateContainer<any>>();
    access: FakeAccessSystem
    storage: FakePersistenceStore
    broadcast: FakeBroadcast
    logger: Logger = {
        log: function (msg: string): void {
            console.log(msg)
        }
    };
    lastAppliedUpdates: RecordOf<WorldUpdates> | undefined = undefined
    applyUpdate(updates: RecordOf<WorldUpdates>): Error | undefined {
        this.lastAppliedUpdates = updates
        return undefined
    }
}