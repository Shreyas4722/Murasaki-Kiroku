/* Store for the private Claude page, where Claude itself signs the person in. */
import photos from './device-photos.js';
const SIGNED_OUT = 'Your saved tasks can’t be opened here. Sign in to Claude with your own account, then open this page again.';
let coll = null;
export default {
  photos,
  open(onRows, onProblem) {
    let off = () => {}, dead = false;
    (async () => {
      try {
        const [db, user] = await Promise.all([window.claude?.use('db'), window.claude?.use('user')]);
        const id = db && await user?.id();
        if (dead) return;
        if (!id) return onProblem(SIGNED_OUT);
        coll = db.collection('data/users/' + id);
        off = coll.onSnapshot(snap => onRows(snap.docs.map(d => ({ id: d.id, data: d.data() })), !snap.metadata.fromCache),
          () => onProblem('The connection to your saved tasks was lost. Reload the page to carry on.'));
      } catch { onProblem(SIGNED_OUT); }
    })();
    return () => { dead = true; off(); };
  },
  async merge(id, data) {
    const ref = coll.doc(id);
    if ((await ref.get()).exists) await ref.update(data); else await ref.set(data);
  },
};
