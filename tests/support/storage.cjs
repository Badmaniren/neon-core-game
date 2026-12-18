module.exports = function storage(entries = {}) {
  const values = new Map(Object.entries(entries));
  const writes = [];
  return {
    values, writes,
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) {
      writes.push(key);
      if (this.fail === key) throw Error('Quota exceeded');
      if (this.ignore !== key) values.set(key, String(value));
    }
  };
};
