package com.rideup.service;

import com.rideup.exception.AppException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@Slf4j
public class FileService {

    private static final long MAX_FILE_SIZE = 10L * 1024 * 1024; // 10MB
    private static final Set<String> ALLOWED_TYPES = Set.of(
        "image/jpeg", "image/png", "image/webp"
    );
    private static final List<String> PRIVATE_PREFIXES = List.of(
        "cccd-front-", "cccd-back-", "gplx-", "vehicle-reg-", "report-evidence-"
    );

    private final RestTemplate restTemplate;
    private final String supabaseUrl;
    private final String serviceKey;
    private final String publicBucket;
    private final String privateBucket;

    public FileService(RestTemplate restTemplate,
                       @Value("${supabase.url}") String supabaseUrl,
                       @Value("${supabase.service-key}") String serviceKey,
                       @Value("${supabase.public-bucket}") String publicBucket,
                       @Value("${supabase.private-bucket}") String privateBucket) {
        this.restTemplate = restTemplate;
        this.supabaseUrl = supabaseUrl.replaceAll("/+$", "");
        this.serviceKey = serviceKey;
        this.publicBucket = publicBucket;
        this.privateBucket = privateBucket;
    }

    public static boolean hasFile(MultipartFile file) {
        return file != null && !file.isEmpty();
    }

    public static boolean isPrivate(String filename) {
        return PRIVATE_PREFIXES.stream().anyMatch(filename::startsWith);
    }

    public String upload(MultipartFile file, String prefix) {
        validate(file);
        String filename = prefix + "-" + UUID.randomUUID() + "." + extensionOf(file.getContentType());
        boolean isPrivate = isPrivate(filename);
        String bucket = isPrivate ? privateBucket : publicBucket;

        HttpHeaders headers = authHeaders();
        headers.setContentType(MediaType.parseMediaType(file.getContentType()));
        try {
            restTemplate.exchange(objectUrl(bucket, filename), HttpMethod.POST,
                new HttpEntity<>(file.getBytes(), headers), String.class);
        } catch (IOException | RestClientException e) {
            log.error("Upload Supabase lỗi ({}/{}): {}", bucket, filename, e.getMessage());
            throw new RuntimeException("Không thể lưu file: " + e.getMessage(), e);
        }
        log.info("Saved upload to Supabase {}/{}", bucket, filename);

        return isPrivate
            ? "/uploads/" + filename
            : supabaseUrl + "/storage/v1/object/public/" + publicBucket + "/" + filename;
    }

    public ResponseEntity<byte[]> download(String filename) {
        String bucket = isPrivate(filename) ? privateBucket : publicBucket;
        try {
            ResponseEntity<byte[]> res = restTemplate.exchange(objectUrl(bucket, filename), HttpMethod.GET,
                new HttpEntity<>(authHeaders()), byte[].class);
            MediaType type = res.getHeaders().getContentType();
            return ResponseEntity.ok()
                .contentType(type != null ? type : MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CACHE_CONTROL, "private, max-age=3600")
                .body(res.getBody());
        } catch (HttpClientErrorException e) {
            int status = e.getStatusCode().value();
            if (status == 404 || status == 400) {
                throw AppException.notFound("Không tìm thấy ảnh");
            }
            throw new RuntimeException("Không thể tải file: " + e.getMessage(), e);
        }
    }

    private String objectUrl(String bucket, String filename) {
        return supabaseUrl + "/storage/v1/object/" + bucket + "/" + filename;
    }

    private HttpHeaders authHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.set("apikey", serviceKey);
        headers.setBearerAuth(serviceKey);
        return headers;
    }

    private void validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw AppException.badRequest("File ảnh không được trống");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw AppException.badRequest("File ảnh vượt quá 10MB");
        }
        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_TYPES.contains(contentType.toLowerCase())) {
            throw AppException.badRequest("Chỉ chấp nhận ảnh JPEG/PNG/WebP");
        }
    }

    private String extensionOf(String contentType) {
        return switch (contentType.toLowerCase()) {
            case "image/jpeg" -> "jpg";
            case "image/png" -> "png";
            case "image/webp" -> "webp";
            default -> "bin";
        };
    }
}
