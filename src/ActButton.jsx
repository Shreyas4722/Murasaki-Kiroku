/* A button that reports on its own work: spinner while saving, then the result, then back to normal. */
import { useEffect, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
export default function ActButton({ label, action, ok, ...rest }) {
  const [end, setEnd] = useState('');
  useEffect(() => { if (!end) return; const t = setTimeout(() => setEnd(''), 1800); return () => clearTimeout(t); }, [end]);
  const text = end === 'ok' ? ok : end === 'bad' ? 'Didn’t save' : label;
  return <Button {...rest} label={text} data-result={end || undefined} clickAction={async () => { const r = await action(); if (r !== undefined) setEnd(r ? 'ok' : 'bad'); }} />;
}
