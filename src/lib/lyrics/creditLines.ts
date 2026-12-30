/** 作词、作曲这类署名行，中英文都认 */
const CREDIT_LINE =
  /^(?:[^:：]{0,6}[词曲编制作唱录混母][^:：]{0,4}|(?:lyrics?|lyricist|music|composer|composed|written|produced|producer|arranged|arranger|mixed|mastered|vocals?)(?: by)?)\s*[:：]/i;

export const isCreditLine = (line: string): boolean => CREDIT_LINE.test(line);
