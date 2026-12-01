package baylor.csi5324.careerbridge.service;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Locale;

// The file types the applicant's resume (UC-03) and the recruiter's offer letter (UC-15) may have. The name, the type
// the browser declares and the first bytes must agree, so a renamed file is refused. A browser that does not know
// the type declares application/octet-stream, or nothing.
enum DocumentFormat {
    PDF(".pdf", "application/pdf", "%PDF"),
    DOCX(".docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "PK\u0003\u0004");

    final String extension;
    final String contentType;
    final byte[] signature;

    DocumentFormat(String extension, String contentType, String signature) {
        this.extension = extension;
        this.contentType = contentType;
        this.signature = signature.getBytes(StandardCharsets.ISO_8859_1);
    }

    boolean matches(String fileName, String declaredType, byte[] content) {
        return fileName.toLowerCase(Locale.ROOT).endsWith(extension)
                && (declaredType == null || declaredType.isBlank()
                    || declaredType.equals("application/octet-stream") || declaredType.equals(contentType))
                && content.length >= signature.length
                && Arrays.equals(content, 0, signature.length, signature, 0, signature.length);
    }
}
