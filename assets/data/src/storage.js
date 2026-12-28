class EJS_STORAGE {
    constructor(dbName, storeName) {
        this.dbName = dbName;
        this.storeName = storeName;
    }
    run(action, fallback) {
        return new Promise(resolve => {
            const fail = () => resolve(fallback);
            try {
                const open = window.indexedDB.open(this.dbName, 1);
                open.onerror = fail;
                open.onblocked = fail;
                open.onupgradeneeded = () => {
                    if (!open.result.objectStoreNames.contains(this.storeName)) open.result.createObjectStore(this.storeName);
                };
                open.onsuccess = () => {
                    const db = open.result;
                    try {
                        const tx = db.transaction([this.storeName], "readwrite");
                        const request = action(tx.objectStore(this.storeName));
                        tx.oncomplete = () => { db.close(); resolve(request.result); };
                        tx.onabort = () => { db.close(); fail(); };
                    } catch(e) {
                        db.close();
                        fail();
                    }
                };
            } catch(e) {
                fail();
            }
        });
    }
    async addFileToDB(key, add) {
        if (key === "?EJS_KEYS!") return;
        const keys = await this.get("?EJS_KEYS!") || [];
        const index = keys.indexOf(key);
        if (add && index === -1) keys.push(key);
        if (!add && index !== -1) keys.splice(index, 1);
        await this.put("?EJS_KEYS!", keys);
    }
    get(key) {
        return this.run(store => store.get(key));
    }
    async put(key, data) {
        await this.run(store => store.put(data, key));
        await this.addFileToDB(key, true);
    }
    async remove(key) {
        await this.run(store => store.delete(key));
        await this.addFileToDB(key, false);
    }
    async getSizes() {
        const sizes = {};
        for (const key of await this.get("?EJS_KEYS!") || []) {
            const result = await this.get(key);
            if (result && result.data && typeof result.data.byteLength === "number") sizes[key] = result.data.byteLength;
        }
        return sizes;
    }
}

class EJS_DUMMYSTORAGE {
    async addFileToDB() {}
    async get() {}
    async put() {}
    async remove() {}
    async getSizes() { return {}; }
}

window.EJS_STORAGE = EJS_STORAGE;
window.EJS_DUMMYSTORAGE = EJS_DUMMYSTORAGE;
