import { describe, expect, it } from 'vitest';
import { detectDelimiter, guessColumn, parseCSV, toCSV, toTable } from './csv';

describe('parseCSV', () => {
  it('tırnak içindeki ayraçları ve satır sonlarını korur', () => {
    expect(parseCSV('a,b\n1,"x, y"\n2,"çok\nsatırlı"')).toEqual([['a', 'b'], ['1', 'x, y'], ['2', 'çok\nsatırlı']]);
  });

  it('kaçışlı tırnakları ("") tek tırnağa çevirir', () => {
    expect(parseCSV('t\n"He said ""hi"""')).toEqual([['t'], ['He said "hi"']]);
  });

  it('alan ortasındaki tırnağı metnin parçası sayar', () => {
    expect(parseCSV('a;b\n=HYPERLINK("x") hi;2')).toEqual([['a', 'b'], ['=HYPERLINK("x") hi', '2']]);
    expect(parseCSV('t\nhe said "hi"')).toEqual([['t'], ['he said "hi"']]);
  });

  it('BOM, CRLF ve boş satırları temizler', () => {
    expect(parseCSV('\uFEFFa;b\r\n1;2\r\n\r\n')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('detectDelimiter', () => {
  it('tırnak içindeki karakterleri saymaz', () => {
    // Tırnak içinde virgül var ama asıl ayraç noktalı virgül.
    expect(detectDelimiter('"a,b";c\n1;2')).toBe(';');
  });

  it('alan ortasındaki ve kaçışlı tırnaklar tespiti bozmaz', () => {
    expect(detectDelimiter('say "hi", ok;x;y\n1;2;3')).toBe(';');
    expect(detectDelimiter('"a ""b"", c, d";x\n1;2')).toBe(';');
  });

  it('sekmeyi tanır, ayraç yoksa virgül varsayar', () => {
    expect(detectDelimiter('a\tb\tc')).toBe('\t');
    expect(detectDelimiter('text')).toBe(',');
  });
});

describe('toTable / guessColumn', () => {
  it('boş başlıklara ad verir', () => {
    expect(toTable([['', 'text'], ['1', 'hi']]).headers).toEqual(['sütun_1', 'text']);
  });

  it('Kaggle ve yaygın sütun adlarını tahmin eder', () => {
    expect(guessColumn(['ItemID', 'Sentiment', 'SentimentText'], 'text')).toBe('SentimentText');
    expect(guessColumn(['id', 'tweet', 'created_at'], 'date')).toBe('created_at');
    expect(guessColumn(['id', 'body'], 'platform')).toBe('');
  });
});

describe('toCSV', () => {
  const body = (csv: string) => csv.replace(/^\uFEFF/, '').split('\r\n');

  it('Excel için BOM ve noktalı virgül kullanır', () => {
    const csv = toCSV(['a', 'b'], [['1', '2']]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(body(csv)).toEqual(['a;b', '1;2']);
  });

  it('formül sanılabilecek hücrelerin başına kesme işareti koyar', () => {
    const rows = body(toCSV(['t'], [['@support help'], ['=HYPERLINK("x")'], ['+1'], ['-great'], ['normal']]));
    expect(rows.slice(1)).toEqual(["'@support help", '"\'=HYPERLINK(""x"")"', "'+1", "'-great", 'normal']);
  });

  it('ayraç, tırnak ve satır sonu içeren hücreleri tırnaklar', () => {
    expect(body(toCSV(['t'], [['a;b'], ['a,b'], ['x\ny']])).slice(1)).toEqual(['"a;b"', 'a,b', '"x\ny"']);
  });

  it('kendi ürettiği dosyayı geri okuyabilir', () => {
    const rows = [['Hello; world', '0,9400'], ['"quoted"', '0,1000']];
    expect(parseCSV(toCSV(['text', 'p'], rows))).toEqual([['text', 'p'], ...rows]);
  });
});
