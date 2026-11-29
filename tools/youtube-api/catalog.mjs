/* Only combinations supported by the official channel reports matrix.
 * https://developers.google.com/youtube/analytics/channel_reports
 */
export const SCOPES=Object.freeze([
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly'
]);
const usage='views,engagedViews,estimatedMinutesWatched';
const retention='audienceWatchRatio,relativeRetentionPerformance,startedWatching,stoppedWatching,totalSegmentImpressions';
const basic=usage+',averageViewDuration,averageViewPercentage,likes,comments,shares,videosAddedToPlaylists,videosRemovedFromPlaylists,subscribersGained,subscribersLost';
const specs=[
  ['overview','',basic],['daily','day',basic],['traffic','insightTrafficSourceType',usage],
  ['devices','deviceType,operatingSystem',usage],['countries','country',usage],
  ['demographics','ageGroup,gender','viewerPercentage'],['subscribed','subscribedStatus',usage]
];
export const REPORTS=Object.freeze(specs.map(([id,dimensions,metrics])=>Object.freeze({
  id,dimensions,metrics,scopes:['channel','video'],window:id==='daily'?'split_daily':'whole_window'
})).concat(Object.freeze({id:'retention',dimensions:'elapsedVideoTimeRatio',metrics:retention,scopes:['video'],window:'whole_window'})));
export const CHANNEL_PARTS='snippet,contentDetails,statistics,status,topicDetails,brandingSettings,localizations';
export const UPLOAD_PARTS='snippet,contentDetails,status';
export const VIDEO_PARTS='snippet,contentDetails,statistics,status,topicDetails,recordingDetails,liveStreamingDetails,localizations';
export const BULK_TYPES=Object.freeze([
  'channel_basic_a3','channel_traffic_source_a3','channel_device_os_a3','channel_demographics_a1',
  'channel_sharing_service_a2','channel_cards_a1','channel_end_screens_a2','channel_subtitles_a3',
  'channel_combined_a3','channel_reach_basic_a1','channel_reach_combined_a1'
]);
export const DOC=Object.freeze({
  dataChannels:'https://developers.google.com/youtube/data/reference/rest/v3/channels/list',
  dataUploads:'https://developers.google.com/youtube/data/reference/rest/v3/playlistItems/list',
  dataVideos:'https://developers.google.com/youtube/data/reference/rest/v3/videos/list',
  analyticsReports:'https://developers.google.com/youtube/analytics/channel_reports',
  analyticsQuery:'https://developers.google.com/youtube/analytics/reference/reports/query',
  bulkReports:'https://developers.google.com/youtube/reporting/v1/reports',
  bulkChannel:'https://developers.google.com/youtube/reporting/v1/reports/channel_reports',
  bulkRequest:'https://developers.google.com/youtube/reporting/v1/reference/rest/v1/jobs.reports/list'
});
