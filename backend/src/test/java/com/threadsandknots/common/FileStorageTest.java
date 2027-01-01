package com.threadsandknots.common;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class FileStorageTest {

    @Test
    void fileTypeComesFromContentAndNamesAreMadeSafe() {
        assertThat(FileStorage.detectType(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x00}))
                .isEqualTo("image/jpeg");
        assertThat(FileStorage.detectType("%PDF-1.7".getBytes())).isEqualTo("application/pdf");
        assertThat(FileStorage.detectType("RIFF1234WEBPVP8 ".getBytes())).isEqualTo("image/webp");
        assertThat(FileStorage.detectType("<html><script>".getBytes())).isNull();
        assertThat(FileStorage.safeFileName("..\\..\\evil<name>.exe", "image/png")).isEqualTo("evilname.png");
        assertThat(FileStorage.safeFileName(null, "application/pdf")).isEqualTo("attachment.pdf");
    }
}
