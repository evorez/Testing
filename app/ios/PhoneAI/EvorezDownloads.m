#import <Foundation/Foundation.h>
#import <React/RCTEventEmitter.h>

static NSString *const EvorezDownloadEvent = @"EvorezDownloadEvent";
static char EvorezDownloadsQueueKey;

@interface EvorezDownloadJob : NSObject
@property (nonatomic, assign) NSInteger jobId;
@property (nonatomic, copy) NSString *urlString;
@property (nonatomic, copy) NSString *toFile;
@property (nonatomic, copy) NSDictionary *headers;
@property (nonatomic, strong) NSURLSessionDataTask *task;
@property (nonatomic, strong) NSFileHandle *fileHandle;
@property (nonatomic, strong) NSMutableData *errorBody;
@property (nonatomic, assign) long long offset;
@property (nonatomic, assign) long long written;
@property (nonatomic, assign) long long total;
@property (nonatomic, assign) NSInteger statusCode;
@property (nonatomic, assign) double maxBytesPerSecond;
@property (nonatomic, assign) double bytesSinceThrottle;
@property (nonatomic, assign) double lastProgressAt;
@property (nonatomic, assign) NSUInteger generation;
@property (nonatomic, assign) BOOL responseIsError;
@property (nonatomic, assign) BOOL pauseRequested;
@property (nonatomic, assign) BOOL paused;
@property (nonatomic, assign) BOOL throttling;
@property (nonatomic, assign) BOOL cancelled;
@property (nonatomic, assign) BOOL finished;
@end

@implementation EvorezDownloadJob
@end

// RCTEventEmitter is required both for the module interface and for
// sendEventWithName:body:. The session delegate queue serializes all job
// state transitions with the React methods below.
@interface EvorezDownloads : RCTEventEmitter <NSURLSessionDataDelegate>
@end

@interface EvorezDownloads ()
@property (nonatomic, strong) NSMutableDictionary<NSNumber *, EvorezDownloadJob *> *jobs;
@property (nonatomic, strong) NSURLSession *session;
@property (nonatomic, strong) dispatch_queue_t downloadQueue;
@property (nonatomic, assign) NSInteger nextJobId;

- (void)startTaskForJob:(EvorezDownloadJob *)job;
- (void)restartJobFromBeginning:(EvorezDownloadJob *)job;
- (void)acknowledgePauseForJob:(EvorezDownloadJob *)job;
- (void)performSync:(dispatch_block_t)block;
- (long long)fileSizeAtPath:(NSString *)path;
- (NSString *)headerValue:(NSString *)name inResponse:(NSHTTPURLResponse *)response;
- (BOOL)parseContentRange:(NSString *)value
                    start:(long long *)start
                    total:(long long *)total;
- (EvorezDownloadJob *)jobForTask:(NSURLSessionTask *)task;
- (BOOL)openFileForJob:(EvorezDownloadJob *)job append:(BOOL)append;
- (void)emitBeginForJob:(EvorezDownloadJob *)job;
- (void)emitProgressForJob:(EvorezDownloadJob *)job;
- (void)emit:(NSString *)type job:(EvorezDownloadJob *)job body:(NSDictionary *)body;
- (void)finishJob:(EvorezDownloadJob *)job
             type:(NSString *)type
            error:(NSString *)error
           status:(NSInteger)status
             body:(NSString *)body
        deleteFile:(BOOL)deleteFile;
@end

@implementation EvorezDownloads

RCT_EXPORT_MODULE(EvorezDownloads);

- (instancetype)init
{
  if ((self = [super init])) {
    _jobs = [NSMutableDictionary dictionary];
    _downloadQueue = dispatch_queue_create("In.evorez.ai.downloads", DISPATCH_QUEUE_SERIAL);
    dispatch_queue_set_specific(_downloadQueue, &EvorezDownloadsQueueKey, &EvorezDownloadsQueueKey, NULL);
    NSURLSessionConfiguration *configuration = [NSURLSessionConfiguration defaultSessionConfiguration];
    _session = [NSURLSession sessionWithConfiguration:configuration
                                             delegate:self
                                        delegateQueue:_downloadQueue];
  }
  return self;
}

- (NSArray<NSString *> *)supportedEvents
{
  return @[EvorezDownloadEvent];
}

- (void)performSync:(dispatch_block_t)block
{
  if (dispatch_get_specific(&EvorezDownloadsQueueKey)) {
    block();
  } else {
    dispatch_sync(_downloadQueue, block);
  }
}

- (long long)fileSizeAtPath:(NSString *)path
{
  NSDictionary *attributes = [[NSFileManager defaultManager]
                              attributesOfItemAtPath:path error:nil];
  return [attributes[NSFileSize] longLongValue];
}

- (NSString *)headerValue:(NSString *)name inResponse:(NSHTTPURLResponse *)response
{
  for (id key in response.allHeaderFields) {
    if ([key isKindOfClass:[NSString class]] &&
        [key caseInsensitiveCompare:name] == NSOrderedSame) {
      return [[response.allHeaderFields objectForKey:key] description];
    }
  }
  return nil;
}

- (BOOL)parseContentRange:(NSString *)value
                    start:(long long *)start
                    total:(long long *)total
{
  if (!value.length) return NO;
  NSRegularExpression *expression = [NSRegularExpression
      regularExpressionWithPattern:@"bytes\\s+(\\d+)-(\\d+)/(\\d+|\\*)"
                           options:NSRegularExpressionCaseInsensitive
                             error:nil];
  NSTextCheckingResult *match = [expression firstMatchInString:value
                                                       options:0
                                                         range:NSMakeRange(0, value.length)];
  if (!match || match.numberOfRanges < 4) return NO;
  *start = [[value substringWithRange:[match rangeAtIndex:1]] longLongValue];
  long long end = [[value substringWithRange:[match rangeAtIndex:2]] longLongValue];
  NSString *totalString = [value substringWithRange:[match rangeAtIndex:3]];
  *total = [totalString isEqualToString:@"*"] ? 0 : [totalString longLongValue];
  return end >= *start && (*total == 0 || *total > end);
}

RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD(start:(NSString *)url
                                      toFile:(NSString *)toFile
                                      headers:(NSDictionary *)headers
                                      maxBytesPerSecond:(double)maxBytesPerSecond)
{
  __block NSNumber *result = nil;
  [self performSync:^{
    EvorezDownloadJob *job = [EvorezDownloadJob new];
    job.jobId = ++_nextJobId;
    job.urlString = url;
    job.toFile = toFile;
    job.headers = [headers copy] ?: @{};
    job.maxBytesPerSecond = maxBytesPerSecond;
    job.errorBody = [NSMutableData data];
    job.offset = [self fileSizeAtPath:toFile];
    job.written = job.offset;
    _jobs[@(job.jobId)] = job;
    result = @(job.jobId);

    NSURL *URL = [NSURL URLWithString:url];
    BOOL validScheme = [URL.scheme isEqualToString:@"https"] ||
                       [URL.scheme isEqualToString:@"http"];
    if (!URL || !URL.host || !validScheme) {
      [self finishJob:job
                 type:@"failed"
                error:@"Invalid download URL."
               status:0
                 body:nil
           deleteFile:NO];
      return;
    }
    [self startTaskForJob:job];
  }];
  return result;
}

RCT_EXPORT_METHOD(pause:(NSNumber *)jobId)
{
  [self performSync:^{
    EvorezDownloadJob *job = _jobs[jobId];
    if (!job || job.finished || job.cancelled || job.paused || job.pauseRequested) return;

    // Cancel this task and invalidate its identity before acknowledging the
    // pause. Any already queued delegate callback for it is then ignored.
    // Resume creates a fresh task with a Range header; no bytes are lost.
    job.pauseRequested = YES;
    NSURLSessionDataTask *task = job.task;
    job.task = nil;
    [task cancel];
    [self acknowledgePauseForJob:job];
  }];
}

RCT_EXPORT_METHOD(resume:(NSNumber *)jobId)
{
  [self performSync:^{
    EvorezDownloadJob *job = _jobs[jobId];
    if (!job || job.finished || job.cancelled || (!job.paused && !job.pauseRequested)) return;
    job.paused = NO;
    job.pauseRequested = NO;
    [self startTaskForJob:job];
  }];
}

RCT_EXPORT_METHOD(cancel:(NSNumber *)jobId)
{
  [self performSync:^{
    EvorezDownloadJob *job = _jobs[jobId];
    if (!job || job.finished) return;
    job.cancelled = YES;
    job.pauseRequested = NO;
    NSURLSessionDataTask *task = job.task;
    job.task = nil;
    [task cancel];
    [self finishJob:job
               type:@"cancelled"
              error:nil
             status:0
               body:nil
         deleteFile:YES];
  }];
}

RCT_EXPORT_METHOD(setSpeedLimit:(NSNumber *)jobId
                          maxBytesPerSecond:(double)maxBytesPerSecond)
{
  [self performSync:^{
    EvorezDownloadJob *job = _jobs[jobId];
    if (job && !job.finished) {
      job.maxBytesPerSecond = MAX(0.0, maxBytesPerSecond);
    }
  }];
}

- (void)startTaskForJob:(EvorezDownloadJob *)job
{
  if (job.finished || job.cancelled) return;
  [job.fileHandle closeFile];
  job.fileHandle = nil;

  // Always derive the offset from disk. This also makes Resume safe after a
  // pause requested while the response or a throttle block was in flight.
  job.offset = [self fileSizeAtPath:job.toFile];
  job.written = job.offset;
  job.generation += 1;
  job.statusCode = 0;
  job.total = 0;
  job.responseIsError = NO;
  job.paused = NO;
  job.pauseRequested = NO;
  job.throttling = NO;
  job.bytesSinceThrottle = 0;
  job.lastProgressAt = 0;
  [job.errorBody setLength:0];

  NSURL *URL = [NSURL URLWithString:job.urlString];
  NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:URL];
  request.timeoutInterval = 30;
  [job.headers enumerateKeysAndObjectsUsingBlock:^(id key, id value, BOOL *stop) {
    [request setValue:[value description] forHTTPHeaderField:[key description]];
  }];
  if (job.offset > 0) {
    [request setValue:[NSString stringWithFormat:@"bytes=%lld-", job.offset]
   forHTTPHeaderField:@"Range"];
  }
  NSURLSessionDataTask *task = [_session dataTaskWithRequest:request];
  job.task = task;
  [task resume];
}

- (void)restartJobFromBeginning:(EvorezDownloadJob *)job
{
  NSURLSessionDataTask *task = job.task;
  job.task = nil;
  [task cancel];
  job.offset = 0;
  job.written = 0;
  [[NSFileManager defaultManager] removeItemAtPath:job.toFile error:nil];
  [self startTaskForJob:job];
}

- (void)acknowledgePauseForJob:(EvorezDownloadJob *)job
{
  if (!job.pauseRequested || job.finished || job.cancelled) return;
  job.pauseRequested = NO;
  job.paused = YES;
  [job.fileHandle closeFile];
  job.fileHandle = nil;
  job.written = [self fileSizeAtPath:job.toFile];
  [self emit:@"paused"
          job:job
         body:@{@"bytesWritten": @(job.written), @"contentLength": @(job.total)}];
}

- (EvorezDownloadJob *)jobForTask:(NSURLSessionTask *)task
{
  for (EvorezDownloadJob *job in _jobs.allValues) {
    if (job.task == task && !job.finished) return job;
  }
  return nil;
}

- (void)URLSession:(NSURLSession *)session
          dataTask:(NSURLSessionDataTask *)dataTask
didReceiveResponse:(NSURLResponse *)response
 completionHandler:(void (^)(NSURLSessionResponseDisposition disposition))completionHandler
{
  EvorezDownloadJob *job = [self jobForTask:dataTask];
  if (!job || job.cancelled) {
    completionHandler(NSURLSessionResponseCancel);
    return;
  }
  if (![response isKindOfClass:[NSHTTPURLResponse class]]) {
    [self finishJob:job type:@"failed" error:@"Invalid HTTP response." status:0 body:nil deleteFile:NO];
    completionHandler(NSURLSessionResponseCancel);
    return;
  }

  NSHTTPURLResponse *http = (NSHTTPURLResponse *)response;
  job.statusCode = http.statusCode;
  job.responseIsError = job.statusCode < 200 || job.statusCode >= 300;
  [job.errorBody setLength:0];

  if (job.offset > 0 && job.statusCode == 416) {
    // The partial file is already complete or its range is no longer
    // valid. Restart from zero rather than retrying the same 416 forever.
    [self restartJobFromBeginning:job];
    completionHandler(NSURLSessionResponseCancel);
    return;
  }

  if (job.responseIsError) {
    // The error body is kept separately and is never appended to the model.
    completionHandler(NSURLSessionResponseAllow);
    return;
  }

  BOOL append = NO;
  if (job.offset > 0 && job.statusCode == 200) {
    // The server ignored Range and sent the complete object from byte zero.
    job.offset = 0;
    job.written = 0;
  } else if (job.statusCode == 206) {
    long long rangeStart = 0;
    long long rangedTotal = 0;
    NSString *contentRange = [self headerValue:@"Content-Range" inResponse:http];
    BOOL valid = [self parseContentRange:contentRange start:&rangeStart total:&rangedTotal];
    if (!valid || (job.offset > 0 && rangeStart != job.offset) ||
        (job.offset == 0 && rangeStart != 0)) {
      if (job.offset > 0) {
        [self restartJobFromBeginning:job];
        completionHandler(NSURLSessionResponseCancel);
        return;
      }
      [self finishJob:job type:@"failed" error:@"Invalid Content-Range response." status:job.statusCode body:nil deleteFile:NO];
      completionHandler(NSURLSessionResponseCancel);
      return;
    }
    append = job.offset > 0;
    job.total = rangedTotal;
  } else if (job.offset > 0) {
    // Another successful status is not a valid append response. Restart
    // from zero; the next response will be handled as a fresh download.
    [self restartJobFromBeginning:job];
    completionHandler(NSURLSessionResponseCancel);
    return;
  }

  if (![self openFileForJob:job append:append]) {
    completionHandler(NSURLSessionResponseCancel);
    [self finishJob:job type:@"failed" error:@"Could not open the partial file." status:job.statusCode body:nil deleteFile:NO];
    return;
  }

  long long expected = response.expectedContentLength;
  if (append) {
    if (job.total <= 0 && expected > 0) job.total = job.offset + expected;
  } else if (expected > 0) {
    job.total = expected;
  }
  [self emitBeginForJob:job];
  completionHandler(NSURLSessionResponseAllow);
}

- (void)URLSession:(NSURLSession *)session
          dataTask:(NSURLSessionDataTask *)dataTask
    didReceiveData:(NSData *)data
{
  EvorezDownloadJob *job = [self jobForTask:dataTask];
  if (!job || job.finished || job.cancelled) return;
  if (job.responseIsError) {
    if (job.errorBody.length < 16000) [job.errorBody appendData:data];
    return;
  }
  if (!job.fileHandle) {
    NSURLSessionDataTask *task = job.task;
    job.task = nil;
    [task cancel];
    [self finishJob:job type:@"failed" error:@"The partial file is not open." status:job.statusCode body:nil deleteFile:NO];
    return;
  }

  @try {
    [job.fileHandle writeData:data];
  } @catch (NSException *exception) {
    NSURLSessionDataTask *task = job.task;
    job.task = nil;
    [task cancel];
    [self finishJob:job type:@"failed" error:exception.reason status:job.statusCode body:nil deleteFile:NO];
    return;
  }
  job.written += data.length;
  double now = [[NSDate date] timeIntervalSince1970];
  if (now - job.lastProgressAt >= 0.25) {
    job.lastProgressAt = now;
    [self emitProgressForJob:job];
  }

  if (job.maxBytesPerSecond > 0 && !job.throttling) {
    job.bytesSinceThrottle += data.length;
    double quantum = MAX(1.0, job.maxBytesPerSecond * 0.1);
    if (job.bytesSinceThrottle >= quantum) {
      job.bytesSinceThrottle = 0;
      job.throttling = YES;
      NSURLSessionDataTask *task = job.task;
      NSUInteger generation = job.generation;
      [task suspend];
      dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.1 * NSEC_PER_SEC)), _downloadQueue, ^{
        // A timer from an older task must not clear or resume a newer
        // generation after Pause/Resume or a range restart.
        if (job.task != task || job.generation != generation ||
            job.cancelled || job.finished) return;
        job.throttling = NO;
        if (!job.paused && !job.pauseRequested) {
          [task resume];
        }
      });
    }
  }
}

- (void)URLSession:(NSURLSession *)session
              task:(NSURLSessionTask *)task
didCompleteWithError:(NSError *)error
{
  EvorezDownloadJob *job = [self jobForTask:task];
  if (!job || job.finished) return;
  [job.fileHandle closeFile];
  job.fileHandle = nil;

  if (job.cancelled) {
    [self finishJob:job type:@"cancelled" error:nil status:0 body:nil deleteFile:YES];
    return;
  }
  if (job.pauseRequested) {
    job.task = nil;
    [self acknowledgePauseForJob:job];
    return;
  }
  if (error) {
    // A dropped connection is retryable. Keep the bytes already on disk.
    [self finishJob:job type:@"failed" error:error.localizedDescription status:job.statusCode body:nil deleteFile:NO];
    return;
  }
  if (job.responseIsError) {
    NSString *body = [[NSString alloc] initWithData:job.errorBody encoding:NSUTF8StringEncoding];
    [self finishJob:job type:@"done" error:nil status:job.statusCode body:body deleteFile:NO];
    return;
  }

  job.written = [self fileSizeAtPath:job.toFile];
  [self emitProgressForJob:job];
  [self finishJob:job type:@"done" error:nil status:job.statusCode body:nil deleteFile:NO];
}

- (BOOL)openFileForJob:(EvorezDownloadJob *)job append:(BOOL)append
{
  NSFileManager *manager = [NSFileManager defaultManager];
  if (append) {
    if (![manager fileExistsAtPath:job.toFile]) return NO;
  } else {
    [manager removeItemAtPath:job.toFile error:nil];
    if (![manager createFileAtPath:job.toFile contents:nil attributes:nil]) return NO;
    job.offset = 0;
    job.written = 0;
  }
  job.fileHandle = [NSFileHandle fileHandleForWritingAtPath:job.toFile];
  if (!job.fileHandle) return NO;
  if (append) [job.fileHandle seekToEndOfFile];
  return YES;
}

- (void)emitBeginForJob:(EvorezDownloadJob *)job
{
  [self emit:type:@"begin" job:job body:@{
    @"statusCode": @(job.statusCode),
    @"contentLength": @(job.total),
    @"bytesWritten": @(job.written),
  }];
}

- (void)emitProgressForJob:(EvorezDownloadJob *)job
{
  [self emit:type:@"progress" job:job body:@{
    @"contentLength": @(job.total),
    @"bytesWritten": @(job.written),
  }];
}

- (void)emit:(NSString *)type job:(EvorezDownloadJob *)job body:(NSDictionary *)body
{
  NSMutableDictionary *event = [NSMutableDictionary dictionaryWithDictionary:body ?: @{}];
  event[@"jobId"] = @(job.jobId);
  event[@"type"] = type;
  if (!event[@"bytesWritten"]) event[@"bytesWritten"] = @(job.written);
  if (!event[@"contentLength"]) event[@"contentLength"] = @(job.total);
  [self sendEventWithName:EvorezDownloadEvent body:event];
}

- (void)finishJob:(EvorezDownloadJob *)job
             type:(NSString *)type
            error:(NSString *)error
           status:(NSInteger)status
             body:(NSString *)body
        deleteFile:(BOOL)deleteFile
{
  if (job.finished) return;
  job.finished = YES;
  job.task = nil;
  [job.fileHandle closeFile];
  job.fileHandle = nil;
  if (deleteFile) [[NSFileManager defaultManager] removeItemAtPath:job.toFile error:nil];
  [_jobs removeObjectForKey:@(job.jobId)];

  NSMutableDictionary *event = [NSMutableDictionary dictionary];
  event[@"jobId"] = @(job.jobId);
  event[@"type"] = type;
  event[@"statusCode"] = @(status);
  event[@"bytesWritten"] = @([self fileSizeAtPath:job.toFile]);
  event[@"contentLength"] = @(job.total);
  if (error) event[@"error"] = error;
  if (body.length) event[@"body"] = [body substringToIndex:MIN(body.length, (NSUInteger)16000)];
  [self sendEventWithName:EvorezDownloadEvent body:event];
}

- (void)invalidate
{
  [self performSync:^{
    for (EvorezDownloadJob *job in _jobs.allValues) {
      NSURLSessionDataTask *task = job.task;
      job.task = nil;
      job.finished = YES;
      [task cancel];
      [job.fileHandle closeFile];
      job.fileHandle = nil;
      // Do not delete partial files during app teardown: they are resume
      // data for the next launch.
    }
    [_jobs removeAllObjects];
    [_session invalidateAndCancel];
  }];
  [super invalidate];
}

@end
