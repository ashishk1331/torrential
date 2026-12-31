// Compiled on every platform, and empty but on Android.
#ifdef __ANDROID__
#include <netdb.h>
#include <stdlib.h>
#include <string.h>
#include <dlfcn.h>

// Android's struct addrinfo puts ai_canonname before ai_addr, while Blood 0.0.19 reads the
// Linux layout where offset 24 is ai_addr. Give both fields the same pointer so either layout
// finds the address, and free our own copy in freeaddrinfo.
typedef int (*real_getaddrinfo_fn)(const char *, const char *, const struct addrinfo *, struct addrinfo **);
typedef void (*real_freeaddrinfo_fn)(struct addrinfo *);

static real_getaddrinfo_fn real_getaddrinfo(void) {
    static real_getaddrinfo_fn fn;
    if (fn == NULL) fn = (real_getaddrinfo_fn)dlsym(RTLD_NEXT, "getaddrinfo");
    return fn;
}

static real_freeaddrinfo_fn real_freeaddrinfo(void) {
    static real_freeaddrinfo_fn fn;
    if (fn == NULL) fn = (real_freeaddrinfo_fn)dlsym(RTLD_NEXT, "freeaddrinfo");
    return fn;
}

static void release_custom(struct addrinfo *list) {
    while (list != NULL) {
        struct addrinfo *next = list->ai_next;
        free(list->ai_addr);
        free(list);
        list = next;
    }
}

int getaddrinfo(const char *node, const char *service, const struct addrinfo *hints, struct addrinfo **result) {
    real_getaddrinfo_fn call = real_getaddrinfo();
    if (call == NULL) return EAI_FAIL;
    struct addrinfo *found = NULL;
    int code = call(node, service, hints, &found);
    if (code != 0) return code;
    struct addrinfo *head = NULL;
    struct addrinfo **tail = &head;
    int failed = 0;
    for (struct addrinfo *item = found; item != NULL; item = item->ai_next) {
        struct addrinfo *copy = (struct addrinfo *)calloc(1, sizeof(struct addrinfo));
        if (copy == NULL) { failed = 1; break; }
        copy->ai_flags = item->ai_flags;
        copy->ai_family = item->ai_family;
        copy->ai_socktype = item->ai_socktype;
        copy->ai_protocol = item->ai_protocol;
        copy->ai_addrlen = item->ai_addrlen;
        copy->ai_addr = (struct sockaddr *)malloc(item->ai_addrlen);
        if (copy->ai_addr == NULL) { free(copy); failed = 1; break; }
        memcpy(copy->ai_addr, item->ai_addr, item->ai_addrlen);
        copy->ai_canonname = (char *)copy->ai_addr;
        copy->ai_next = NULL;
        *tail = copy;
        tail = &copy->ai_next;
    }
    real_freeaddrinfo_fn release = real_freeaddrinfo();
    if (release != NULL) release(found);
    if (failed || head == NULL) {
        release_custom(head);
        return EAI_MEMORY;
    }
    *result = head;
    return 0;
}

void freeaddrinfo(struct addrinfo *list) {
    release_custom(list);
}
#else
typedef int torrential_android_dns_unused; // ISO C wants a declaration in every file.
#endif
