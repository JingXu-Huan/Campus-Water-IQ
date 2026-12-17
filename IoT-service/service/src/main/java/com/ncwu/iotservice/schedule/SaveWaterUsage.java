package com.ncwu.iotservice.schedule;

import com.ncwu.common.domain.vo.Result;
import com.ncwu.common.enums.CampusEnum;
import com.ncwu.iotservice.config.ServiceConfig;
import com.ncwu.iotservice.entity.WaterUsageRecord;
import com.ncwu.iotservice.mapper.WaterUsageRecordMapper;
import com.ncwu.iotservice.service.IoTDataService;
import com.ncwu.iotservice.service.impl.IoTDataServiceImpl;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

import static com.ncwu.iotservice.util.DataFormatUtils.getDateFormatBo;

/**
 * 每天24点准时调用方法，保存当天用水量到数据库
 *
 * @author jingxu
 * @version 1.0.0
 * @since 2026/3/8
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SaveWaterUsage {
    private static final int SCHEDULER_POOL_SIZE = 10;
    private static final int DAILY_SAVE_HOUR = 23;
    private static final int DAILY_SAVE_MINUTE = 59;

    private final WaterUsageRecordMapper waterUsageRecordMapper;
    private final IoTDataService ioTDataService;
    private final ServiceConfig serviceConfig;

    /**
     * 调度器，用于管理定时任务
     */
    private ScheduledExecutorService scheduler;

    double sum = 0;
    private String lastExecutionDate = "";

    @PostConstruct
    public void init() {
        //使用虚拟线程
        scheduler = Executors.newScheduledThreadPool(SCHEDULER_POOL_SIZE, Thread.ofVirtual().factory());
        // 启动定时任务
        run();
    }

    public void run() {
        scheduler.scheduleAtFixedRate(this::saveDailyWaterUsage, 0, serviceConfig.getSaveTimeInterval(), TimeUnit.SECONDS);
    }

    public void saveDailyWaterUsage() {
        LocalDateTime now = LocalDateTime.now();
        String currentDate = now.toLocalDate().toString();
        
        // 23:59执行每日保存任务，且当天未执行过
        if (now.getHour() == DAILY_SAVE_HOUR && now.getMinute() == DAILY_SAVE_MINUTE && !currentDate.equals(lastExecutionDate)) {
            log.info("开始执行每日用水量保存任务...");
            for (int i = CampusEnum.MIN_CODE; i <= CampusEnum.MAX_CODE; i++) {
                saveSchoolUsage(i, sum, now);
            }
            log.info("每日用水量保存任务执行完成");
            sum = 0;
            lastExecutionDate = currentDate;
        }
        int saveTimeInterval = serviceConfig.getSaveTimeInterval();
        for (int j = CampusEnum.MIN_CODE; j <= CampusEnum.MAX_CODE; j++) {
            // 只查询最近 saveTimeInterval 分钟的数据,前一个时间段我们已经查过了
            LocalDateTime startTime = now.minusMinutes(saveTimeInterval);
            IoTDataServiceImpl.DateFormatBo dateFormatBo = getDateFormatBo(startTime, now);
            Result<Double> schoolUsage = ioTDataService
                    .getSchoolUsageFromDb(j, dateFormatBo.startTime(), dateFormatBo.endTime());
            Double data = schoolUsage.getData();
            if (data != null) {
                sum += data;
            }
        }
    }

    /**
     * 保存单个校区的用水量
     */
    private void saveSchoolUsage(Integer school, double usage, LocalDateTime now) {
        WaterUsageRecord waterUsageRecord = new WaterUsageRecord();
        waterUsageRecord.setUsage(usage);
        waterUsageRecord.setSchool(school);
        waterUsageRecord.setRecordDate(now);
        waterUsageRecordMapper.insert(waterUsageRecord);
    }
}
