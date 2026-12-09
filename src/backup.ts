export interface PersistenceStore {
    save(id: string, json: string): void
    delete(id: string): void
    createFromId(id: string): object
}

export class BrowserPersistenceStore implements PersistenceStore { 
    store = new Storage()

    save(id: string, json: string): void {
        this.store.setItem(id, json)
    }

    delete(id: string): void {
        this.store.removeItem(id)
    }

    createFromId(id: string): object {
        const json = this.store.getItem(id)
        if (json) {
            return JSON.parse(json)
        }
        throw new Error(id + " not found")
    }
}

export class InMemoryStore implements PersistenceStore {
    store: Map<string, string> = new Map()

    save(id: string, json: string): void {
        this.store.set(id, json)
    }

    delete(id: string): void {
        this.store.delete(id)
    }

    createFromId(id: string): object {
        const json = this.store.get(id)
        if (json) {
            return JSON.parse(json)
        }
        throw new Error(id + " not found")
    }
}