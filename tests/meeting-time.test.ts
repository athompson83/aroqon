import { expect, it } from "vitest";
import { easternMeeting, googleSlot } from "@/lib/meeting-time";

it("round-trips Eastern appointments through UTC in winter and summer", () => {
  for (const [date, start, end] of [
    ["2027-01-07", "2027-01-08T03:00:00.000Z", "2027-01-08T03:45:00.000Z"],
    ["2027-07-07", "2027-07-08T02:00:00.000Z", "2027-07-08T02:45:00.000Z"],
  ]) {
    const meeting = { date, start: "22:00", end: "22:45" };
    expect(googleSlot(meeting)).toEqual({ start, end });
    expect(easternMeeting(start, end)).toEqual(meeting);
  }
});

it("interprets absolute Google timestamps in Eastern time, including midnight", () => {
  expect(easternMeeting("2028-02-29T10:30:00+05:30", "2028-02-29T00:20-05:00")).toEqual({
    date: "2028-02-29",
    start: "00:00",
    end: "00:20",
  });
});

it("defaults an omitted end to 20 elapsed minutes without crossing midnight", () => {
  expect(googleSlot({ date: "2027-01-07", start: "14:00" })).toEqual({
    start: "2027-01-07T19:00:00.000Z",
    end: "2027-01-07T19:20:00.000Z",
  });
  expect(googleSlot({ date: "2027-01-07", start: "23:40" })).toBeNull();
  expect(googleSlot({ date: "2027-03-14", start: "01:50" })).toEqual({
    start: "2027-03-14T06:50:00.000Z",
    end: "2027-03-14T07:10:00.000Z",
  });
});

it("rejects skipped and repeated Eastern minutes at either boundary", () => {
  for (const meeting of [
    { date: "2027-03-14", start: "02:00" },
    { date: "2027-03-14", start: "01:00", end: "02:59" },
    { date: "2027-11-07", start: "01:30" },
    { date: "2027-11-07", start: "00:45" },
    { date: "2027-11-07", start: "00:45", end: "01:30" },
  ])
    expect(googleSlot(meeting)).toBeNull();
  for (const offset of ["-04:00", "-05:00"]) {
    const repeated = "2027-11-07T01:30:00" + offset;
    expect(easternMeeting(repeated, "2027-11-07T02:30:00-05:00")).toBeNull();
    expect(easternMeeting("2027-11-07T00:30:00-04:00", repeated)).toBeNull();
  }
});

it("rejects malformed or nonpositive HQ slots", () => {
  const meeting = { date: "2027-01-07", start: "09:00", end: "10:00" };
  for (const change of [
    { date: "2027-02-29" },
    { date: "2027-04-31" },
    { start: "9:00" },
    { start: "09:00:00" },
    { end: "" },
    { end: "24:00" },
    { end: "09:00" },
    { end: "08:00" },
    { end: "10:60" },
  ])
    expect(googleSlot({ ...meeting, ...change })).toBeNull();
});

it("rejects dates without offsets, invalid timestamps, lost precision and overnight events", () => {
  const start = "2027-01-07T19:00:00Z";
  for (const end of [
    start,
    "2027-01-07T18:00:00Z",
    "2027-01-07",
    "2027-01-07T20:00:00",
    "2027-01-07T20:00:00+25:00",
    "2027-01-07T20:00:01Z",
    "2027-01-07T20:00:00.0001Z",
    "2027-01-07T24:00:00Z",
    "2027-01-08T05:00:00Z",
  ])
    expect(easternMeeting(start, end)).toBeNull();
  expect(easternMeeting("2027-02-29T19:00:00Z", "2027-03-01T20:00:00Z")).toBeNull();
});
