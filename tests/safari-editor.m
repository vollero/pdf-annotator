// Run the packaged extension with Apple's native Web Extension controller on macOS.
#import <AppKit/AppKit.h>
#import <WebKit/WebKit.h>

static WKWebView *editor;
static NSWindow *window;

@interface EditorTab : NSObject <WKWebExtensionTab>
@property (nonatomic, weak) id<WKWebExtensionWindow> parent;
@end
@implementation EditorTab
- (WKWebView *)webViewForWebExtensionContext:(WKWebExtensionContext *)context { return editor; }
- (id<WKWebExtensionWindow>)windowForWebExtensionContext:(WKWebExtensionContext *)context { return self.parent; }
@end

@interface EditorWindow : NSObject <WKWebExtensionWindow>
@property (nonatomic, strong) EditorTab *tab;
@end
@implementation EditorWindow
- (NSArray *)tabsForWebExtensionContext:(WKWebExtensionContext *)context { return @[self.tab]; }
- (id<WKWebExtensionTab>)activeTabForWebExtensionContext:(WKWebExtensionContext *)context { return self.tab; }
- (BOOL)isPrivateForWebExtensionContext:(WKWebExtensionContext *)context { return NO; }
@end

static void fail(NSString *reason) {
    NSLog(@"Safari extension check failed: %@", reason);
    [editor evaluateJavaScript:@"JSON.stringify([location.href, document.readyState, document.querySelector('#save-state')?.textContent, document.querySelector('#toast')?.textContent, document.querySelector('.paper')?.outerHTML.slice(0,200), window.marginTestErrors, document.visibilityState, [innerWidth,innerHeight], ['#scroller','.page-row','.paper'].map(s=>document.querySelector(s)?.getBoundingClientRect().toJSON()), document.querySelectorAll('.thumbnail canvas').length])"
        completionHandler:^(id value, NSError *error) { NSLog(@"Editor state: %@ %@", value, error); }];
    [[NSRunLoop mainRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:1]];
    exit(1);
}

static void waitUntil(BOOL (^ready)(void), NSString *description) {
    NSDate *deadline = [NSDate dateWithTimeIntervalSinceNow:75];
    while (!ready()) {
        if ([deadline timeIntervalSinceNow] <= 0) fail(description);
        NSEvent *event = [NSApp nextEventMatchingMask:NSEventMaskAny
            untilDate:[NSDate dateWithTimeIntervalSinceNow:0.05] inMode:NSDefaultRunLoopMode dequeue:YES];
        if (event) [NSApp sendEvent:event];
        [NSApp updateWindows];
    }
}

static id evaluate(WKWebView *view, NSString *script) {
    __block BOOL done = NO;
    __block id value;
    [view callAsyncJavaScript:script arguments:@{} inFrame:nil inContentWorld:WKContentWorld.pageWorld
        completionHandler:^(id result, NSError *error) {
            if (error) fail(error.description);
            value = result;
            done = YES;
        }];
    waitUntil(^BOOL{ return done; }, script);
    return value;
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 3) fail(@"Expected the unpacked extension folder and PDF output path");
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
        [NSApp finishLaunching];
        NSURL *folder = [NSURL fileURLWithPath:@(argv[1]) isDirectory:YES];
        __block WKWebExtension *extension;
        [WKWebExtension extensionWithResourceBaseURL:folder completionHandler:^(WKWebExtension *result, NSError *error) {
            if (error) fail(error.description);
            extension = result;
        }];
        waitUntil(^BOOL{ return extension != nil; }, @"Reading the extension");
        if (!extension.hasBackgroundContent || extension.errors.count) fail(extension.errors.description);
        WKWebExtensionController *controller = [WKWebExtensionController new];
        WKWebExtensionContext *context = [[WKWebExtensionContext alloc] initForExtension:extension];
        NSError *error = nil;
        if (![controller loadExtensionContext:context error:&error]) fail(error.description);
        NSRect bounds = NSMakeRect(0, 0, 1280, 900);
        window = [[NSWindow alloc] initWithContentRect:bounds styleMask:NSWindowStyleMaskTitled
            backing:NSBackingStoreBuffered defer:NO];
        WKWebViewConfiguration *configuration = context.webViewConfiguration;
        NSString *diagnostics = @"window.marginTestErrors = []; const record = (...m) => marginTestErrors.push(m.map(String).join(' '));"
            "addEventListener('securitypolicyviolation', e => record(e.effectiveDirective, e.blockedURI));"
            "addEventListener('error', e => record(e.message, e.filename, e.target?.src), true);"
            "addEventListener('unhandledrejection', e => record(e.reason));"
            "for (const name of ['warn','error']) { const log = console[name].bind(console); console[name] = (...m) => { record(...m); log(...m); }; }";
        [configuration.userContentController addUserScript:[[WKUserScript alloc] initWithSource:diagnostics injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
        WKWebView *view = [[WKWebView alloc] initWithFrame:bounds configuration:configuration];
        editor = view;
        __attribute__((objc_precise_lifetime)) EditorWindow *host = [EditorWindow new];
        host.tab = [EditorTab new];
        host.tab.parent = host;
        [controller didOpenWindow:host];
        [controller didOpenTab:host.tab];
        [controller didFocusWindow:host];
        window.contentView = view;
        [window center];
        [window makeKeyAndOrderFront:nil];
        [NSApp activate];
        [view loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@"index.html" relativeToURL:context.baseURL]]];
        NSString *ready = @"return !!document.querySelector('.paper.current[data-ready=true]') && !!document.querySelector('[data-id=sample-note].card-body')";
        waitUntil(^BOOL{ return !view.loading && [evaluate(view, ready) boolValue]; }, @"Rendering the sample PDF");
        NSString *message = @"Review saved in Safari";
        evaluate(view, @"if (!browser.runtime.getManifest().name.includes('Margin')) throw Error('Missing extension runtime');"
            "const card = document.querySelector('.card-body[data-id=sample-note]').closest('.card');"
            "card.querySelector('.more').click();"
            "[...card.querySelectorAll('button')].find(b => b.textContent.trim() === 'Edit note').click();"
            "document.querySelector('#note-text').value = 'Review saved in Safari';"
            "document.querySelector('#note-save').click();");
        NSString *saved = @"return document.querySelector('#cards')?.textContent.includes('Review saved in Safari') && document.querySelector('#save-state')?.textContent.includes('Saved locally')";
        waitUntil(^BOOL{ return [evaluate(view, saved) boolValue]; }, @"Saving the edited note");
        [view reload];
        waitUntil(^BOOL{ return !view.loading && [evaluate(view, ready) boolValue] && [evaluate(view, saved) boolValue]; }, @"Restoring the note");
        NSString *data = evaluate(view, @"const downloaded = new Promise((resolve,reject) => {"
            "const create = URL.createObjectURL.bind(URL); let pdf;"
            "URL.createObjectURL = blob => { if(blob.type === 'application/pdf') pdf = blob; return create(blob); };"
            "document.addEventListener('click', event => { const link = event.target.closest('a[download]');"
            "if (!link) return; event.preventDefault();"
            "if (!pdf || link.download !== 'Reading the Alps-annotated.pdf') { reject(Error('Unexpected download')); return; }"
            "const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.readAsDataURL(pdf); }, true);"
            "}); document.querySelector('#share').click(); document.querySelector('#export').click(); return await downloaded;");
        NSData *bytes = [[NSData alloc] initWithBase64EncodedString:data options:0];
        if (![bytes writeToFile:@(argv[2]) atomically:YES]) fail(@"Writing the export");
        NSLog(@"Restored and exported: %@", message);
    }
    return 0;
}
