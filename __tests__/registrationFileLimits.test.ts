import {
  MAX_REGISTRATION_FILE_BYTES,
  base64ByteSize,
  formatMegabytes,
  registrationFileSizeError,
  registrationFilesBytes,
} from '../src/utils/registrationFileLimits';

const MB = 1024 * 1024;

describe('base64ByteSize', () => {
  it('works out the decoded size, allowing for padding', () => {
    expect(base64ByteSize('')).toBe(0);
    expect(base64ByteSize('QQ==')).toBe(1);
    expect(base64ByteSize('QUI=')).toBe(2);
    expect(base64ByteSize('QUJD')).toBe(3);
  });
});

describe('formatMegabytes', () => {
  it('rounds to one decimal place', () => {
    expect(formatMegabytes(2.4 * MB)).toBe('2.4 MB');
    expect(formatMegabytes(MB)).toBe('1 MB');
    expect(formatMegabytes(10)).toBe('0.1 MB');
  });
});

describe('registrationFileSizeError', () => {
  it('accepts a PDF up to 1 MB', () => {
    expect(registrationFileSizeError(MAX_REGISTRATION_FILE_BYTES)).toBeNull();
    expect(registrationFileSizeError(0.5 * MB, 2 * MB)).toBeNull();
  });

  it('rejects a PDF over 1 MB, saying how big it is', () => {
    expect(registrationFileSizeError(2.4 * MB)).toBe('This file is 2.4 MB. Please upload a PDF under 1 MB.');
  });

  it('rejects a PDF that takes the documents over 3 MB together', () => {
    expect(registrationFileSizeError(0.9 * MB, 2.5 * MB)).toMatch(/3\.4 MB together.*under 3 MB in total/);
  });
});

describe('registrationFilesBytes', () => {
  it('adds up the uploaded files, skipping missing ones', () => {
    expect(registrationFilesBytes([{ base64: 'QUJD' }, null, { base64: 'QQ==' }])).toBe(4);
  });
});
