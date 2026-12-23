package com.threadsandknots.production;

import static org.assertj.core.api.Assertions.assertThat;

import com.threadsandknots.order.OrderEnums.ItemStatus;
import com.threadsandknots.production.ProductionEnums.TaskStatus;
import com.threadsandknots.production.ProductionEnums.TaskType;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class ProductionRulesTest {

    @Test
    void tasksFollowTheirLifecycleAndOnlyManagersCancel() {
        assertThat(ProductionRules.nextStatuses(TaskStatus.PENDING, true))
                .containsExactly(TaskStatus.IN_PROGRESS, TaskStatus.CANCELLED);
        assertThat(ProductionRules.nextStatuses(TaskStatus.IN_PROGRESS, false))
                .containsExactly(TaskStatus.ON_HOLD, TaskStatus.DONE);
        assertThat(ProductionRules.canMove(TaskStatus.PENDING, TaskStatus.DONE)).isFalse();
        assertThat(ProductionRules.canMove(TaskStatus.ON_HOLD, TaskStatus.IN_PROGRESS)).isTrue();
        assertThat(ProductionRules.nextStatuses(TaskStatus.DONE, true)).isEmpty();
        assertThat(ProductionRules.noteRequired(TaskStatus.ON_HOLD)).isTrue();
        assertThat(ProductionRules.noteRequired(TaskStatus.DONE)).isFalse();
    }

    @Test
    void workStartsOnlyWhenTheGarmentHasReachedItsStage() {
        assertThat(ProductionRules.canStart(TaskType.CUTTING, ItemStatus.RECEIVED)).isTrue();
        assertThat(ProductionRules.canStart(TaskType.STITCHING, ItemStatus.RECEIVED)).isFalse();
        assertThat(ProductionRules.canStart(TaskType.STITCHING, ItemStatus.CUTTING)).isTrue();
        assertThat(ProductionRules.canStart(TaskType.STITCHING, ItemStatus.STITCHING)).isTrue();
        assertThat(ProductionRules.canStart(TaskType.EMBROIDERY, ItemStatus.CUTTING)).isTrue();
        assertThat(ProductionRules.canStart(TaskType.ALTERATION, ItemStatus.TRIAL)).isTrue();
        assertThat(ProductionRules.canStart(TaskType.ALTERATION, ItemStatus.STITCHING)).isFalse();
        assertThat(ProductionRules.canStart(TaskType.FINISHING, ItemStatus.QUALITY_CHECK)).isTrue();
        assertThat(ProductionRules.canStart(TaskType.FINISHING, ItemStatus.READY)).isFalse();
        assertThat(ProductionRules.canPlan(ItemStatus.READY)).isTrue();
        assertThat(ProductionRules.canPlan(ItemStatus.DELIVERED)).isFalse();
        assertThat(ProductionRules.canPlan(ItemStatus.DRAFT)).isFalse();
    }

    @Test
    void onlyWorkThatCanStillHappenCanBePlanned() {
        assertThat(ProductionRules.canPlan(TaskType.STITCHING, ItemStatus.RECEIVED)).isTrue();
        assertThat(ProductionRules.canPlan(TaskType.CUTTING, ItemStatus.STITCHING)).isFalse();
        assertThat(ProductionRules.canPlan(TaskType.STITCHING, ItemStatus.EMBROIDERY)).isTrue();
        assertThat(ProductionRules.canPlan(TaskType.STITCHING, ItemStatus.TRIAL)).isFalse();
        assertThat(ProductionRules.canPlan(TaskType.ALTERATION, ItemStatus.RECEIVED)).isFalse();
        assertThat(ProductionRules.canPlan(TaskType.ALTERATION, ItemStatus.READY)).isTrue();
        assertThat(ProductionRules.canPlan(TaskType.FINISHING, ItemStatus.READY)).isFalse();
    }

    @Test
    void onlyOpenTasksPastTheirDueDateAreOverdue() {
        LocalDate today = LocalDate.of(2026, 12, 23);
        assertThat(ProductionRules.isOverdue(TaskStatus.IN_PROGRESS, today.minusDays(1), today)).isTrue();
        assertThat(ProductionRules.isOverdue(TaskStatus.DONE, today.minusDays(1), today)).isFalse();
        assertThat(ProductionRules.isOverdue(TaskStatus.PENDING, today, today)).isFalse();
    }

    @Test
    void alterationsRememberWhereTheyCameFrom() {
        assertThat(ProductionGuard.sourceFor(ItemStatus.TRIAL)).isEqualTo(ProductionEnums.AlterationSource.TRIAL);
        assertThat(ProductionGuard.sourceFor(ItemStatus.QUALITY_CHECK))
                .isEqualTo(ProductionEnums.AlterationSource.QUALITY_CHECK);
        assertThat(ProductionGuard.sourceFor(ItemStatus.READY)).isEqualTo(ProductionEnums.AlterationSource.REQUEST);
    }
}
