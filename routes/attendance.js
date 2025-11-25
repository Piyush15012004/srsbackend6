import express from "express";
import Attendance from "../models/Attendance.js";
import Visit from "../models/Visit.js";
import { employeeAuth } from "../middleware/employeeAuth.js";

const router = express.Router();

// ===============================
// EMPLOYEE CHECK-IN (NO IMAGE UPLOAD)
// ===============================
router.post("/checkin", employeeAuth, async function(req, res) {
    try {
        const employee = req.employee;

        // Only meter reading comes from frontend
        const meterReading = parseFloat(req.body.meterReading);
        if (isNaN(meterReading)) {
            return res.status(400).json({
                success: false,
                error: "Meter reading is required",
            });
        }

        const today = new Date().toISOString().split("T")[0];

        const existing = await Attendance.findOne({
            employeeId: employee._id,
            date: today,
        });

        if (existing) {
            return res.status(400).json({
                success: false,
                error: "Already checked in today",
                attendance: existing,
            });
        }

        const attendance = new Attendance({
            employeeId: employee._id,
            date: today,
            checkInTime: new Date(),
            meterStart: meterReading,
            selfieImage: null,
            meterStartImage: null,
            status: "active",
            is_completed: false,
        });

        await attendance.save();

        return res.json({
            success: true,
            message: "Check-in successful",
            attendance,
        });
    } catch (err) {
        console.error("CHECK-IN ERROR:", err);
        return res.status(500).json({
            success: false,
            error: "Server error",
        });
    }
});

// ===============================
// TODAY'S ATTENDANCE
// ===============================
router.get("/today/:employeeId", employeeAuth, async function(req, res) {
    try {
        const employeeId = req.params.employeeId;
        const today = new Date().toISOString().split("T")[0];

        const attendance = await Attendance.findOne({
            employeeId: employeeId,
            date: today,
        });

        return res.json({
            success: true,
            attendance: attendance ? attendance : null,
        });
    } catch (err) {
        console.error("TODAY ATTENDANCE ERROR:", err);
        return res.status(500).json({ success: false, error: "Server error" });
    }
});

// ===============================
// CHECKOUT / END DAY (NO IMAGE UPLOAD)
// ===============================
router.post("/complete/:attendanceId", employeeAuth, async function(req, res) {
    try {
        const attendanceId = req.params.attendanceId;

        const attendance = await Attendance.findById(attendanceId);
        if (!attendance) {
            return res
                .status(404)
                .json({ success: false, error: "Attendance not found" });
        }

        const meterEnd = parseFloat(req.body.endMeterReading);
        if (isNaN(meterEnd)) {
            return res.status(400).json({
                success: false,
                error: "End meter reading is required",
            });
        }

        attendance.meterEnd = meterEnd;
        attendance.checkOutTime = new Date();
        attendance.status = "completed";
        attendance.is_completed = true;

        attendance.meterEndImage = null; // Always null because no uploads

        await attendance.save();

        return res.json({
            success: true,
            message: "Checkout successful",
            attendance,
        });
    } catch (err) {
        console.error("CHECKOUT ERROR:", err);
        return res.status(500).json({
            success: false,
            error: "Server error",
        });
    }
});

// ===============================
// GET ALL ATTENDANCE RECORDS
// ===============================
router.get("/all", async function(req, res) {
    try {
        const records = await Attendance.find()
            .populate("employeeId", "_id full_name employee_id_number")
            .sort({ date: -1, checkInTime: -1 });

        const data = [];

        for (let i = 0; i < records.length; i++) {
            const rec = records[i];

            const visitsCount = await Visit.countDocuments({
                attendance_id: rec._id,
            });

            const totalHours = rec.checkOutTime ?
                (new Date(rec.checkOutTime).getTime() -
                    new Date(rec.checkInTime).getTime()) /
                3600000 :
                0;

            const distance =
                rec.meterEnd && rec.meterStart ?
                rec.meterEnd - rec.meterStart :
                0;

            data.push({
                id: rec._id,
                date: rec.date,
                login_time: rec.checkInTime,
                logout_time: rec.checkOutTime,
                total_hours: totalHours,
                total_kilometers: distance,
                visits_count: visitsCount,
                employee: rec.employeeId ? {
                    _id: rec.employeeId._id,
                    full_name: rec.employeeId.full_name,
                    employee_id_number: rec.employeeId.employee_id_number,
                } : {
                    _id: null,
                    full_name: "Unknown",
                    employee_id_number: "-",
                },
            });
        }

        return res.json({ success: true, records: data });
    } catch (err) {
        console.error("FETCH ALL ATTENDANCE ERROR:", err);
        return res.status(500).json({ success: false, error: "Server error" });
    }
});

export default router;