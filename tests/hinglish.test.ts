// Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved.
import { describe, it, expect } from 'vitest';
import { toRoman, detectLanguage } from '../src/utils/hinglish';

describe('Hindi, Hinglish and English (v0.15)', () => {
  it('writes Devanagari as everyday Hinglish', () => {
    expect(toRoman('कल मीटिंग है')).toBe('kal meeting hai');
    expect(toRoman('हम आपको ईमेल भेजेंगे।')).toBe('ham aapko eemel bhejenge.');
    expect(toRoman('प्रोजेक्ट 5 लाख का है')).toBe('projekt 5 laakh ka hai');
    expect(toRoman('Rahul ने कहा')).toBe('Rahul ne kaha');
  });
  it('keeps numbers and English words', () => {
    expect(toRoman('२०२६ में demo')).toBe('2026 men demo');
  });
  it('tells the three languages apart', () => {
    expect(detectLanguage('कल मीटिंग है, हम आपको ईमेल भेजेंगे')).toBe('hi');
    expect(detectLanguage('kal meeting hai, unko proposal bhejna hai')).toBe('hinglish');
    expect(detectLanguage('Meeting tomorrow, send the proposal by Friday')).toBe('en');
  });
});
