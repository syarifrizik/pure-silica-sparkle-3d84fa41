
UPDATE operation_logs 
SET notes = E'WP biru produksi line A saja, line B perbaikan dinamo kincir.\n[Weather Timeline: cerah]'
WHERE id = '123d9a26-4f3e-4c33-b5cb-82cb2cb52f88';

UPDATE operation_logs 
SET notes = E'WP biru produksi 1 dari 2 line saja.\n[Weather Timeline: cerah]'
WHERE id = 'd3e02a73-4624-414c-afd8-5a498e1a8836';
