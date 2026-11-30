// SignTagService.java — this phone answers as an NFC tag (Type 4, NDEF) with Sign's link (30.11.; NearbyPlugin sets it).
// Another phone held to this one reads the link: with Sign in front, NearbyPlugin's reader takes it; without, Android
// opens the link (the app or the web app), an iPhone shows it as a notice to tap. The tag answers only while a link is
// set (after Sign started once since the phone was switched on) and only when the screen is on and unlocked (the
// system's rule for this kind of service, res/xml/sign_tag.xml).
// The tag: ISO 7816-4 commands for the NDEF application D2760000850101 – select it, select the capability container
// (E103), read it, select the NDEF file (E104), read it in pieces. Nothing can be written to it.
// Limits: the link ≤ ≈ 4 KB (a card of Sign ≈ 400 bytes) · one reader at a time.
package org.signclip.signapp;

import android.nfc.NdefMessage;
import android.nfc.NdefRecord;
import android.nfc.cardemulation.HostApduService;
import android.os.Bundle;
import java.util.Arrays;

public class SignTagService extends HostApduService {
    static volatile String link = "";
    static volatile Runnable onRead = null;

    private static final byte[] SELECT_APP = { 0x00, (byte) 0xA4, 0x04, 0x00, 0x07, (byte) 0xD2, 0x76, 0x00, 0x00, (byte) 0x85, 0x01, 0x01, 0x00 };
    private static final byte[] OK = { (byte) 0x90, 0x00 }, NO = { 0x6A, (byte) 0x82 };
    private static final byte[] CC = { 0x00, 0x0F, 0x20, 0x00, 0x3B, 0x00, 0x34, 0x04, 0x06, (byte) 0xE1, 0x04, 0x0F, (byte) 0xFF, 0x00, (byte) 0xFF };
    private byte[] file = null;
    private boolean selected = false;
    private int which = 0; // 1 = capability container, 2 = NDEF file

    private byte[] ndefFile() {
        if (link == null || link.isEmpty()) return null;
        byte[] msg = new NdefMessage(NdefRecord.createUri(link)).toByteArray();
        byte[] f = new byte[msg.length + 2];
        f[0] = (byte) ((msg.length >> 8) & 0xFF); f[1] = (byte) (msg.length & 0xFF);
        System.arraycopy(msg, 0, f, 2, msg.length);
        return f;
    }

    private static byte[] withOk(byte[] data) { byte[] r = Arrays.copyOf(data, data.length + 2); r[data.length] = (byte) 0x90; r[data.length + 1] = 0x00; return r; }

    @Override
    public byte[] processCommandApdu(byte[] apdu, Bundle extras) {
        if (apdu == null || apdu.length < 4) return NO;
        if (Arrays.equals(apdu, SELECT_APP) || (apdu.length >= 12 && apdu[1] == (byte) 0xA4 && apdu[2] == 0x04 && apdu[5] == (byte) 0xD2 && apdu[11] == 0x01)) {
            file = ndefFile();
            selected = file != null;
            return selected ? OK : NO;
        }
        if (!selected) return NO;
        if (apdu[1] == (byte) 0xA4 && apdu.length >= 7) { // select a file
            int id = ((apdu[5] & 0xFF) << 8) | (apdu[6] & 0xFF);
            which = id == 0xE103 ? 1 : id == 0xE104 ? 2 : 0;
            return which == 0 ? NO : OK;
        }
        if (apdu[1] == (byte) 0xB0) { // read
            byte[] src = which == 1 ? CC : which == 2 ? file : null;
            if (src == null) return NO;
            int off = ((apdu[2] & 0xFF) << 8) | (apdu[3] & 0xFF), len = apdu.length > 4 ? (apdu[4] & 0xFF) : 0;
            if (len == 0) len = 256;
            if (off > src.length) return NO;
            int end = Math.min(src.length, off + len);
            if (which == 2 && end >= src.length && onRead != null) onRead.run(); // the whole link was read: this touch counts on this side too
            return withOk(Arrays.copyOfRange(src, off, end));
        }
        return NO;
    }

    @Override
    public void onDeactivated(int reason) { selected = false; which = 0; }
}
